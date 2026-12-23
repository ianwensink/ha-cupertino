"""Shared fixtures."""

import pytest

# Import early: the test plugin puts its own custom_components first on sys.path.
import custom_components  # noqa: F401


@pytest.fixture(autouse=True)
def _custom_integrations(enable_custom_integrations):
    """Load custom_components from this repository."""
