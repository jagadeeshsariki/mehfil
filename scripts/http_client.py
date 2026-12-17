"""Use macOS's root bundle when python.org Python has no installed CA store."""
from pathlib import Path
import ssl
import sys
from urllib.request import urlopen


def open_url(request, timeout):
    context = ssl.create_default_context()
    if (sys.platform == "darwin" and not context.cert_store_stats()["x509_ca"]
            and Path("/etc/ssl/cert.pem").is_file()):
        context.load_verify_locations(cafile="/etc/ssl/cert.pem")
    return urlopen(request, timeout=timeout, context=context)
