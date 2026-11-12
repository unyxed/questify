from grow import grow


def test_empty_input():
    assert grow([], "a") == ["a"]


def test_result_is_a_different_object():
    original = []
    result = grow(original, 1)
    assert result is not original
    assert original == []


def test_other_values_and_order():
    assert grow(["b", "c"], "d") == ["b", "c", "d"]
    assert grow([None], None) == [None, None]


def test_repeated_calls_do_not_accumulate():
    items = [1]
    first = grow(items, 2)
    second = grow(items, 3)
    assert first == [1, 2]
    assert second == [1, 3]
