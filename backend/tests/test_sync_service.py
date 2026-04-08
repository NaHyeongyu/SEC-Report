from app.services.sync_service import SyncService


def test_pick_infotable_filename_prefers_hyphenated_info_table() -> None:
    service = SyncService.__new__(SyncService)
    filename = service._pick_infotable_filename(
        [
            {"name": "primary_doc.xml"},
            {"name": "Q42025-tfmlp-info-table.xml"},
        ]
    )
    assert filename == "Q42025-tfmlp-info-table.xml"
