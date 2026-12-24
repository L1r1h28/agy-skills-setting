# User Translations (`translations/`)

Drop `<locale>.json` files into this folder to add a new language or override built-in UI and skill translations.

Priority order: **user translation → built-in translation → English original**.

## Rules

- **New languages** (anything other than `en`, `zh-TW`, `zh-CN`, `ja`) **must** include a non-empty `"label"` (display name shown in the language menu).
- Each entry under `"skills"` must include `"sourceName"` and `"sourceDescription"`. If a skill's upstream `name` or `description` changes, the UI falls back automatically.
- Run `bun run cli --help` to inspect translatable keys, scaffold a template, or validate your files.

## Minimal Example (`ko.json`)

```json
{
  "locale": "ko",
  "label": "한국어",
  "ui": {
    "Built-in Skills": "내장 스킬"
  },
  "skills": {
    "memory": {
      "sourceName": "memory",
      "sourceDescription": "Review, understand, update, or delete what the agent remembers across chats.",
      "name": "메모리 관리",
      "description": "대화 간에 에이전트가 기억하는 내용을 확인·수정·삭제합니다."
    }
  }
}
```
