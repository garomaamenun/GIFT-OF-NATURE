import logging
import re
import sys

SENSITIVE_PATTERNS = re.compile(
    r"(password|secret|token|authorization|database_url|r2_secret_access_key|access_key_id)",
    re.IGNORECASE,
)


class SecretScrubbingFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        try:
            msg = record.getMessage()
            if SENSITIVE_PATTERNS.search(msg):
                # Redact common key=value or key: value leaks
                redacted = re.sub(
                    r"((?:password|secret|token|authorization|r2_secret_access_key|access_key_id)\s*[:=]\s*)[^\s,;'\"]+",
                    r"\1[REDACTED]",
                    msg,
                    flags=re.IGNORECASE,
                )
                redacted = re.sub(
                    r"(postgresql(?:\+\w+)?://[^:/@\s]+:)[^@\s]+(@)",
                    r"\1[REDACTED]\2",
                    redacted,
                    flags=re.IGNORECASE,
                )
                record.msg = redacted
                record.args = ()
        except Exception:
            pass
        return True


def configure_logging(debug: bool = False) -> None:
    level = logging.DEBUG if debug else logging.INFO
    handler = logging.StreamHandler(sys.stdout)
    handler.addFilter(SecretScrubbingFilter())
    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%SZ",
    )
    handler.setFormatter(formatter)

    root = logging.getLogger()
    root.setLevel(level)
    root.handlers.clear()
    root.addHandler(handler)


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(name)
