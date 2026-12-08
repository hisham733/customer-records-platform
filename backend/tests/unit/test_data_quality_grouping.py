from __future__ import annotations

from sqlalchemy import select

from app.models.attachment import Attachment
from app.services.data_quality import duplicate_groups, missing_block, summary
from tests.conftest import requires_db
from tests.helpers.data_quality_data import add_customer

pytestmark = requires_db


def test_same_normalized_name_and_block_groups_arabic_variants(db, admin):
    first = add_customer(db, admin, house="43-6", name="أحمد علي", block="4", documents=2)
    second = add_customer(db, admin, house="43-8", name="احمد علي", block=" 4 ", documents=0)
    add_customer(db, admin, house="43-10", name="أحمد علي", block="5")
    add_customer(db, admin, house="43-12", name="أحمد علي", block="6")

    result = duplicate_groups(db)
    assert result.total == 1
    assert result.items[0].member_count == 2
    assert {str(member.id) for member in result.items[0].members} == {str(first.id), str(second.id)}
    assert {member.attachment_count for member in result.items[0].members} == {2, 0}

    missing = missing_block(db)
    assert missing.items == []


def test_summary_and_deterministic_pagination(db, admin):
    for index in range(4):
        add_customer(db, admin, house=f"5{index}-1", name=f"اسم {index}", block="7")
        add_customer(db, admin, house=f"5{index}-2", name=f"اسم {index}", block="7")
    for index in range(3):
        add_customer(db, admin, house=f"6{index}", name=f"بلوك {index}", block="8")

    totals = summary(db)
    assert totals.total_customers == 11
    assert totals.duplicate_groups == 4
    assert totals.duplicate_customers == 8
    assert totals.missing_block_customers == 0
    assert totals.unknown_name_customers == 0

    page_one = duplicate_groups(db, page=1, page_size=2)
    page_two = duplicate_groups(db, page=2, page_size=2)
    assert page_one.total == 4
    assert page_one.pages == 2
    assert len(page_one.items) == 2
    assert len(page_two.items) == 2
    assert {item.group_key for item in page_one.items}.isdisjoint(
        {item.group_key for item in page_two.items}
    )


def test_unknown_names_are_not_duplicate_candidates(db, admin):
    add_customer(db, admin, house="70", name="غير معروف", block="2")
    add_customer(db, admin, house="71", name="غير معروف", block="2")
    add_customer(db, admin, house="72", name="أحمد", block="2", documents=1)
    add_customer(db, admin, house="73", name="احمد", block="2")

    totals = summary(db)
    assert totals.total_customers == 4
    assert totals.unknown_name_customers == 2
    assert totals.duplicate_groups == 1
    assert totals.duplicate_customers == 2

    result = duplicate_groups(db)
    assert result.total == 1
    assert result.items[0].name != "غير معروف"
    assert all(member.full_name != "غير معروف" for member in result.items[0].members)


def test_attachment_counts_follow_uploads_and_deletes(db, admin):
    first = add_customer(db, admin, house="80", name="أحمد", block="3", documents=2)
    add_customer(db, admin, house="81", name="احمد", block="3", documents=1)

    result = duplicate_groups(db)
    counts = sorted(member.attachment_count for member in result.items[0].members)
    assert counts == [1, 2]

    attachment = db.execute(
        select(Attachment).where(Attachment.customer_id == first.id)
    ).scalars().first()
    assert attachment is not None
    db.delete(attachment)
    db.commit()

    result = duplicate_groups(db)
    counts = sorted(member.attachment_count for member in result.items[0].members)
    assert counts == [1, 1]
