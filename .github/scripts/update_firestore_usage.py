import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo


PROJECT = os.environ.get("GOOGLE_CLOUD_PROJECT", "fabimarapp")
DATABASE = os.environ.get("FIRESTORE_DATABASE", "(default)")
TOKEN = os.environ["FIRESTORE_USAGE_ACCESS_TOKEN"]
PACIFIC = ZoneInfo("America/Los_Angeles")
METRICS = {
    "reads": "firestore.googleapis.com/document/read_ops_count",
    "writes": "firestore.googleapis.com/document/write_ops_count",
    "deletes": "firestore.googleapis.com/document/delete_ops_count",
}


class BillingRequiredError(RuntimeError):
    """Cloud Monitoring requires billing for this request."""


def request_json(url, method="GET", body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    request = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        if (error.code == 403 and urllib.parse.urlsplit(url).hostname == "monitoring.googleapis.com"
                and "requires billing to be enabled" in details.lower()):
            raise BillingRequiredError("Cloud Monitoring requiere facturación.") from error
        raise RuntimeError(f"Google API returned {error.code}: {details}") from error


def metric_total(metric_type, start, end):
    filter_text = (
        f'metric.type="{metric_type}" '
        'AND resource.type="firestore.googleapis.com/Database" '
        f'AND resource.labels.database_id="{DATABASE}"'
    )
    params = {
        "filter": filter_text,
        "interval.startTime": start.isoformat(),
        "interval.endTime": end.isoformat(),
        "aggregation.alignmentPeriod": "3600s",
        "aggregation.perSeriesAligner": "ALIGN_SUM",
        "aggregation.crossSeriesReducer": "REDUCE_SUM",
    }
    total = 0
    page_token = None
    while True:
        page_params = dict(params)
        if page_token:
            page_params["pageToken"] = page_token
        url = (
            "https://monitoring.googleapis.com/v3/projects/"
            + urllib.parse.quote(PROJECT, safe="")
            + "/timeSeries?"
            + urllib.parse.urlencode(page_params)
        )
        result = request_json(url)
        for series in result.get("timeSeries", []):
            for point in series.get("points", []):
                value = point.get("value", {})
                total += int(value.get("int64Value", value.get("doubleValue", 0)))
        page_token = result.get("nextPageToken")
        if not page_token:
            return total


def firestore_value(value, kind):
    return {kind: str(value)} if kind == "integerValue" else {kind: value}


def main():
    now = datetime.now(timezone.utc)
    local_now = now.astimezone(PACIFIC)
    local_start = local_now.replace(hour=0, minute=0, second=0, microsecond=0)
    start = local_start.astimezone(timezone.utc)
    end = now

    try:
        totals = {
            key: metric_total(metric_type, start, end)
            for key, metric_type in METRICS.items()
        }
    except BillingRequiredError:
        print("::warning::Cloud Monitoring requiere facturación. No se actualizaron las métricas de uso.")
        return
    fields = {
        "reads": firestore_value(totals["reads"], "integerValue"),
        "writes": firestore_value(totals["writes"], "integerValue"),
        "deletes": firestore_value(totals["deletes"], "integerValue"),
        "periodDate": firestore_value(local_now.date().isoformat(), "stringValue"),
        "updatedAt": firestore_value(now.isoformat().replace("+00:00", "Z"), "timestampValue"),
        "windowStart": firestore_value(start.isoformat().replace("+00:00", "Z"), "timestampValue"),
        "source": firestore_value("Cloud Monitoring", "stringValue"),
    }
    document = {
        "fields": fields,
    }
    path = urllib.parse.quote(
        f"projects/{PROJECT}/databases/{DATABASE}/documents/adminMetrics/firestoreUsage",
        safe="/()",
    )
    url = f"https://firestore.googleapis.com/v1/{path}"
    request_json(url, method="PATCH", body=document)
    print(json.dumps({"periodDate": local_now.date().isoformat(), **totals}))


if __name__ == "__main__":
    main()

