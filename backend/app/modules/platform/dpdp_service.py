"""DPDP privacy service facade re-exporting data export and erasure workflows."""

from app.modules.platform.dpdp_erasure import delete_user_account_dpdp
from app.modules.platform.dpdp_export import export_user_data

__all__ = ["delete_user_account_dpdp", "export_user_data"]
