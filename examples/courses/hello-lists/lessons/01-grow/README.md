# Return a new list

Lists in Python can be changed in place, which is useful but easy to get wrong when other code still holds the same list.

Write `grow(items, x)` in `grow.py`.

- It returns a **new** list containing everything in `items` in the same order, followed by `x`.
- It must **not** change `items`.
- The returned list must be a different object from `items`, even when `items` is empty.

Examples:

```python
grow([1, 2, 3], 4)   # -> [1, 2, 3, 4]
grow([], "a")        # -> ["a"]
```

Read first: *The Python Tutorial, 5.1 "More on Lists"* (see the source pointer in this lesson). Edit `grow.py` in your editor, then run the tests here.
