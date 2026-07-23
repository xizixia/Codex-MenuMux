from pathlib import Path


def read_english() -> str:
    return Path("README.md").read_text(encoding="utf-8")


def read_chinese() -> str:
    return Path("README.zh-CN.md").read_text(encoding="utf-8")


def test_readmes_offer_bidirectional_language_switching():
    english = read_english()
    chinese = read_chinese()

    assert "**English** | [简体中文](README.zh-CN.md)" in english
    assert "[English](README.md) | **简体中文**" in chinese
    assert english.startswith("# ResponseBridge")
    assert chinese.startswith("# ResponseBridge")


def test_readmes_explain_derivative_and_unofficial_status():
    for text in (read_english(), read_chinese()):
        assert "https://github.com/serein431/Codex-Mate" in text
        assert "MIT" in text
        assert "OpenAI" in text
        assert "ATTRIBUTION.md" in text


def test_readmes_recommend_safe_assistant_installation():
    english = read_english()
    chinese = read_chinese()

    for text in (english, chinese):
        assert "https://github.com/xizixia/ResponseBridge" in text
        assert "ResponseBridge-macos.zip" in text
        assert "ResponseBridge-windows.zip" in text
        assert ".sha256" in text
        assert "~/.codex/config.toml" in text
        assert "auth.json" in text
        assert "doctor" in text
        assert "model-router status" in text
        assert "api key" in text.lower()
    assert "Do not quit or restart" in english
    assert "必须先说明会中断什么，并等我明确同意" in chinese


def test_readmes_document_manual_and_source_installation():
    for text in (read_english(), read_chinese()):
        assert "setup.command" in text
        assert "setup.bat" in text
        assert "python -m pip install -e \".[test]\"" in text
        assert "~/Applications/ResponseBridge" in text
        assert "Python 3.11+" in text


def test_readmes_document_router_safety_contract():
    for text in (read_english(), read_chinese()):
        assert 'model_provider = "openai"' in text
        assert "openai_base_url" in text
        assert "model_catalog_json" in text
        assert "model-catalog.json" in text
        assert "127.0.0.1:57321" in text
        assert "provider/model" in text
        assert "task" in text.lower() or "任务" in text
        assert "hot" in text.lower() or "立即生效" in text


def test_readmes_document_recovery_and_diagnostics():
    for text in (read_english(), read_chinese()):
        assert "python -m codex_mate doctor --json" in text
        assert "python -m codex_mate logs" in text
        assert "python -m codex_mate emergency-official --json" in text
        assert "恢复 Codex 官方连接.command" in text
        assert "9229" in text
        assert "57321" in text


def test_readmes_do_not_promote_old_community_or_relay_links():
    for text in (read_english(), read_chinese()):
        assert "discussion-group-qr" not in text
        assert "ai-agent-group-qr" not in text
        assert "corvusapi.org" not in text
        assert "jmrai.net" not in text
        assert "star the repository for me" not in text.lower()
