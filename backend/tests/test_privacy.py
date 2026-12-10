"""Data export and retention cleanup promised by the privacy policy."""
from app import auth
from tests.conftest import login


def test_export_contains_everything_about_me_and_nothing_else(client):
    a, b = login(client, "a@example.com"), login(client, "b@example.com")
    w = client.get("/v1/round", headers=a).json()["cards"][0]["word"]
    client.post("/v1/answers", headers=a, json={"word": w, "ok": True, "verdict": "correct", "heard": "贵"})
    client.get("/v1/round", headers=b)
    r = client.get("/v1/me/export", headers=a)
    assert r.status_code == 200
    assert "attachment" in r.headers["content-disposition"]
    data = r.json()
    assert data["user"]["email"] == "a@example.com"
    assert [x["word"] for x in data["cards"]] == [w]
    assert data["answers"][0]["heard"] == "贵"
    assert len(data["rounds"]) == 1 and len(data["sessions"]) == 1
    assert [e["event"] for e in data["security_log"]] == ["login"]
    assert "b@example.com" not in r.text


def test_cleanup_drops_old_logs_and_dead_sessions(client, pool):
    h = login(client)
    login(client)
    with pool.connection() as c:
        c.execute("UPDATE audit_log SET at = now() - interval '91 days' WHERE id = 1")
        c.execute("""UPDATE sessions SET revoked_at = now() - interval '31 days'
                     WHERE id = (SELECT id FROM sessions ORDER BY created_at DESC LIMIT 1)""")
        assert auth.cleanup(c) == {"audit_log": 1, "sessions": 1}
    assert client.get("/v1/me", headers=h).status_code == 200  # the live session survives
