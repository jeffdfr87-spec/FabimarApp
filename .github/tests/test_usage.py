import importlib.util
import io
import os
import unittest
import urllib.error
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

os.environ.setdefault("FIRESTORE_USAGE_ACCESS_TOKEN", "test")
spec = importlib.util.spec_from_file_location("usage", Path(__file__).resolve().parents[1] / "scripts" / "update_firestore_usage.py")
usage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(usage)

class UsageTests(unittest.TestCase):
    def test_billing_error_does_not_write_metrics(self):
        output = io.StringIO()
        with patch.object(usage, "metric_total", side_effect=usage.BillingRequiredError()), patch.object(usage, "request_json") as request, redirect_stdout(output):
            usage.main()
        request.assert_not_called()
        self.assertIn("No se actualizaron", output.getvalue())

    def test_only_billing_denial_is_skipped(self):
        url = "https://monitoring.googleapis.com/v3/projects/example/timeSeries"
        def error(message):
            return urllib.error.HTTPError(url, 403, "Forbidden", {}, io.BytesIO(message.encode()))
        with patch.object(usage.urllib.request, "urlopen", side_effect=error("This API method requires billing to be enabled")):
            with self.assertRaises(usage.BillingRequiredError):
                usage.request_json(url)
        with patch.object(usage.urllib.request, "urlopen", side_effect=error("Permission denied")):
            with self.assertRaises(RuntimeError) as caught:
                usage.request_json(url)
            self.assertNotIsInstance(caught.exception, usage.BillingRequiredError)

if __name__ == "__main__":
    unittest.main()
