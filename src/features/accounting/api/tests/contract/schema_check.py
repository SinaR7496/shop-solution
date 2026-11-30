"""A small JSON-schema checker for OpenAPI 3.x schemas, enough for contract tests.

Supports $ref (inside the same spec), type (also lists and `nullable`), required,
properties, additionalProperties: false, enum, items, pattern, allOf, anyOf, oneOf.
Returns a list of problems; an empty list means the value matches.
No extra package needed (jsonschema is not in our requirements)."""
from __future__ import annotations

import re
from typing import List

_TYPES = {"object": dict, "array": list, "string": str, "boolean": bool, "null": type(None)}


def resolve(spec: dict, schema: dict) -> dict:
    while isinstance(schema, dict) and "$ref" in schema:
        node = spec
        for part in schema["$ref"].lstrip("#/").split("/"):
            node = node[part]
        schema = node
    return schema or {}


def _type_ok(value, t: str) -> bool:
    if t == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if t == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    return isinstance(value, _TYPES.get(t, object))


def check(spec: dict, schema: dict, value, path: str = "$") -> List[str]:
    schema = resolve(spec, schema)
    problems: List[str] = []
    if value is None and schema.get("nullable"):
        return problems
    for sub in schema.get("allOf", []):
        problems += check(spec, sub, value, path)
    for key in ("anyOf", "oneOf"):
        if key in schema and all(check(spec, sub, value, path) for sub in schema[key]):
            problems.append(f"{path}: matches none of {key}")
    types = schema.get("type")
    if types:
        types = types if isinstance(types, list) else [types]
        if not any(_type_ok(value, t) for t in types):
            return problems + [f"{path}: expected {'/'.join(types)}, got {type(value).__name__} {value!r}"]
    if "enum" in schema and value not in schema["enum"]:
        problems.append(f"{path}: {value!r} not in {schema['enum']}")
    if isinstance(value, str) and "pattern" in schema and not re.search(schema["pattern"], value):
        problems.append(f"{path}: {value!r} does not match {schema['pattern']}")
    if isinstance(value, dict):
        for name in schema.get("required", []):
            if name not in value:
                problems.append(f"{path}: required field '{name}' is missing")
        props = schema.get("properties", {})
        for name, sub in props.items():
            if name in value:
                problems += check(spec, sub, value[name], f"{path}.{name}")
        if schema.get("additionalProperties") is False:
            for name in set(value) - set(props):
                problems.append(f"{path}: field '{name}' is not in the contract")
    if isinstance(value, list) and "items" in schema:
        for i, item in enumerate(value):
            problems += check(spec, schema["items"], item, f"{path}[{i}]")
    return problems


def json_schema(spec: dict, operation: dict, status: str = None) -> dict:
    """Request schema (status None) or response schema for `status` of an operation."""
    if status is None:
        content = resolve(spec, operation.get("requestBody", {})).get("content", {})
    else:
        responses = operation.get("responses", {})
        response = resolve(spec, responses.get(status) or responses.get(int(status)) or {})
        content = response.get("content", {})
    media = content.get("application/json") or next(iter(content.values()), {})
    return media.get("schema", {})
