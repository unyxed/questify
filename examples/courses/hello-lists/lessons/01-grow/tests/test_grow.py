from grow import grow


def test_returns_list_with_item_appended():
    assert grow([1, 2, 3], 4) == [1, 2, 3, 4]


def test_original_is_unchanged():
    original = [1, 2, 3]
    grow(original, 4)
    assert original == [1, 2, 3]


def test_returns_a_list():
    assert isinstance(grow([1], 2), list)
