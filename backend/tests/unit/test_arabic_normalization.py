from __future__ import annotations

from app.services.arabic import build_customer_search_text, normalize_arabic, normalize_house_query


def test_arabic_letter_variants_and_diacritics():
    assert normalize_arabic("أَحْمَد") == "احمد"
    assert normalize_arabic("إحمد") == "احمد"
    assert normalize_arabic("آحمد") == "احمد"
    assert normalize_arabic("مصطفى") == "مصطفي"
    assert normalize_arabic("فاطمة") == "فاطمه"
    assert normalize_arabic("محـــمد") == "محمد"
    assert normalize_arabic("  أحمد   علي  ") == "احمد علي"
    assert normalize_arabic("Ali") == "ali"


def test_search_text_includes_all_four_fields():
    text = build_customer_search_text(
        full_name="أحمد علي",
        block="البلوك 4",
        canonical_house_number="43-6",
        raw_house_number="43 -- 6",
        notes="ملاحظة",
    )
    assert "احمد علي" in text
    assert "البلوك 4" in text
    assert "43-6" in text
    assert "ملاحظه" in text


def test_house_query_folds_leading_zeros_like_stored_numbers():
    assert normalize_house_query("043-06") == "43-6"
    assert normalize_house_query("43 -- 6") == "43-6"
    assert normalize_house_query("007") == "7"
    assert normalize_house_query("A-007") == "a-7"
    assert normalize_house_query("90- -1") == "90-1"
    assert normalize_house_query("128- -3") == "128-3"
