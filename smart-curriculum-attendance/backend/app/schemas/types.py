"""Custom Pydantic field types."""
import re
from typing import Annotated, Any

from pydantic import AfterValidator

# Practical RFC-5322 subset: local-part@label(.label)+ with a 2+ character TLD.
EMAIL_PATTERN = re.compile(
    r"^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"
    r"(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*"
    r"@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+"
    r"[A-Za-z]{2,}$"
)

MAX_EMAIL_LENGTH = 254


def _validate_email(value: Any) -> str:
    """Validate an email address, allowing intranet domains such as `.local`.

    Institutions commonly issue internal addresses (e.g. `admin@smartcampus.local`).
    Those use a reserved TLD that stricter validators reject, so the syntax is
    checked here instead. Deliverability is intentionally not verified.
    """
    if not isinstance(value, str):
        raise ValueError("Enter a valid email address")
    address = value.strip().lower()
    if not address or len(address) > MAX_EMAIL_LENGTH or not EMAIL_PATTERN.match(address):
        raise ValueError("Enter a valid email address")
    return address


EmailStr = Annotated[str, AfterValidator(_validate_email)]
