extends Node
## Autoload "Cloud": konta graczy i zapis w chmurze (Supabase) – to samo konto co w wersji web.
## Logowanie: nazwa użytkownika + hasło (pod spodem e-mail nazwa@skyboss.game).
## Gra działa offline; zapis czeka w kolejce i wysyła się, gdy wróci internet.

signal status_changed
signal user_changed
signal remote_loaded

const URL := "https://lajdtxasstvfsouxdcid.supabase.co"
const KEY := "sb_publishable_LzkNHrI5gpN-8PGsNKcWqg_gWqrhBKz"
const DOMAIN := "skyboss.game"
const SESSION_PATH := "user://cloud_session.json"
const SYNC_PATH := "user://cloud_sync.json"

var session: Dictionary = {}
var user: Dictionary = {}           # {id, name}
var state := "idle"                 # idle | sending | ok | offline | error
var pending := false
var last_sync := 0.0
var known_remote := 0.0
var remote: Dictionary = {}         # {when, meta, data}
var last_err := ""
var _sending := false
var _send_at := -1.0
var _refreshing := false

func _ready() -> void:
	var s: Variant = _read(SESSION_PATH)
	if s is Dictionary and s.has("user"):
		session = s
		user = s.user
	var y: Variant = _read(SYNC_PATH)
	if y is Dictionary:
		pending = y.get("pending", false)
		last_sync = y.get("lastSync", 0.0)
		known_remote = y.get("knownRemote", 0.0)
	var t := Timer.new()
	t.wait_time = 30
	t.autostart = true
	t.timeout.connect(func(): if pending: flush())
	add_child(t)
	if logged_in(): flush.call_deferred()

func _process(_d: float) -> void:
	if _send_at > 0 and U.now_ms() >= _send_at:
		_send_at = -1
		flush()

func logged_in() -> bool:
	return not user.is_empty()

func _read(path: String) -> Variant:
	if not FileAccess.file_exists(path): return null
	return JSON.parse_string(FileAccess.get_file_as_string(path))

func _write(path: String, v: Variant) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(v))

func persist() -> void:
	if session.is_empty(): DirAccess.remove_absolute(SESSION_PATH)
	else: _write(SESSION_PATH, session)

func persist_sync() -> void:
	_write(SYNC_PATH, {"pending": pending, "lastSync": last_sync, "knownRemote": known_remote})

# ---------------------------------------------------------------- HTTP
## Zwraca {ok, status, body, offline, msg, code}
func req(path: String, method := HTTPClient.METHOD_GET, body: Variant = null, auth := true, extra_headers: PackedStringArray = [], retried := false) -> Dictionary:
	var headers := PackedStringArray(["apikey: " + KEY, "Content-Type: application/json"])
	headers.append_array(extra_headers)
	if auth:
		await ensure_token()
		if not session.is_empty(): headers.append("Authorization: Bearer " + str(session.access_token))
	var http := HTTPRequest.new()
	http.timeout = 20
	add_child(http)
	var err := http.request(URL + path, headers, method, "" if body == null else JSON.stringify(body))
	if err != OK:
		http.queue_free()
		return {"ok": false, "offline": true, "status": 0, "msg": "offline"}
	var res: Array = await http.request_completed
	http.queue_free()
	var result: int = res[0]
	var code: int = res[1]
	var txt: String = (res[3] as PackedByteArray).get_string_from_utf8()
	if result != HTTPRequest.RESULT_SUCCESS:
		return {"ok": false, "offline": true, "status": 0, "msg": "offline"}
	var parsed: Variant = JSON.parse_string(txt) if txt != "" else null
	if code < 200 or code >= 300:
		if code == 401 and auth and not retried and not session.is_empty():
			session.expires_at = 0
			return await req(path, method, body, auth, extra_headers, true)
		var msg := "HTTP %d" % code
		var ecode := ""
		if parsed is Dictionary:
			for k in ["msg", "message", "error_description", "error"]:
				if parsed.get(k): msg = str(parsed[k]); break
			ecode = str(parsed.get("error_code", parsed.get("code", "")))
		return {"ok": false, "offline": false, "status": code, "msg": msg, "code": ecode, "body": parsed}
	return {"ok": true, "status": code, "body": parsed}

func ensure_token() -> void:
	if session.is_empty(): return
	if session.get("expires_at", 0) and Time.get_unix_time_from_system() < float(session.expires_at) - 60: return
	if _refreshing:
		while _refreshing: await get_tree().process_frame
		return
	_refreshing = true
	var r := await req("/auth/v1/token?grant_type=refresh_token", HTTPClient.METHOD_POST, {"refresh_token": session.refresh_token}, false)
	if r.ok: set_session(r.body, user.get("name", ""))
	elif not r.offline and r.status >= 400 and r.status < 500:
		session = {}; user = {}
		persist()
		Game.say("☁️ Sesja wygasła – zaloguj się ponownie.", "bad")
		user_changed.emit()
	_refreshing = false

func set_session(d: Dictionary, name: String) -> void:
	var u: Dictionary = d.get("user", {}) if d.get("user") is Dictionary else {}
	var meta: Dictionary = u.get("user_metadata", {}) if u.get("user_metadata") is Dictionary else {}
	if meta.get("username"): name = meta.username
	var exp: float = d.get("expires_at", 0) if d.get("expires_at") else Time.get_unix_time_from_system() + float(d.get("expires_in", 3600))
	session = {"access_token": d.access_token, "refresh_token": d.refresh_token, "expires_at": exp, "user": {"id": u.get("id", user.get("id", "")), "name": name}}
	user = session.user
	persist()
	user_changed.emit()

# ---------------------------------------------------------------- konto
func valid_name(n: String) -> bool:
	return RegEx.create_from_string("^[A-Za-z0-9_.\\-]{3,20}$").search(n) != null

func email(n: String) -> String:
	return n.to_lower() + "@" + DOMAIN

func err_pl(r: Dictionary) -> String:
	if r.get("offline"): return "Brak połączenia z internetem."
	var m := str(r.get("msg", "")).to_lower()
	if "invalid login" in m: return "Zła nazwa użytkownika lub hasło."
	if "already" in m or r.get("code") == "user_already_exists": return "Ta nazwa jest już zajęta."
	if "password" in m and "6" in m: return "Hasło musi mieć co najmniej 6 znaków."
	if "weak" in m: return "Hasło jest za słabe."
	if "email not confirmed" in m: return "Konto czeka na potwierdzenie."
	if "rate limit" in m or r.get("status") == 429: return "Za dużo prób – odczekaj chwilę."
	if "signups not allowed" in m: return "Rejestracja jest wyłączona."
	return "Błąd: " + str(r.get("msg", "?"))

## Zwraca "" gdy OK, inaczej komunikat błędu
func register(name: String, password: String) -> String:
	name = name.strip_edges()
	if not valid_name(name): return "Nazwa: 3–20 znaków (litery, cyfry, _ . -)."
	if password.length() < 6: return "Hasło musi mieć co najmniej 6 znaków."
	var r := await req("/auth/v1/signup", HTTPClient.METHOD_POST, {"email": email(name), "password": password, "data": {"username": name}}, false)
	if not r.ok: return err_pl(r)
	if not (r.body is Dictionary and r.body.get("access_token")):
		return await login(name, password)
	set_session(r.body, name)
	after_login()
	return ""

func login(name: String, password: String) -> String:
	name = name.strip_edges()
	if name == "" or password == "": return "Wpisz nazwę i hasło."
	var r := await req("/auth/v1/token?grant_type=password", HTTPClient.METHOD_POST, {"email": email(name), "password": password}, false)
	if not r.ok: return err_pl(r)
	set_session(r.body, name)
	after_login()
	return ""

func logout() -> void:
	if not session.is_empty(): req("/auth/v1/logout", HTTPClient.METHOD_POST)
	session = {}; user = {}; remote = {}; pending = false; known_remote = 0
	persist(); persist_sync()
	user_changed.emit()

func change_password(password: String) -> String:
	if password.length() < 6: return "Hasło musi mieć co najmniej 6 znaków."
	var r := await req("/auth/v1/user", HTTPClient.METHOD_PUT, {"password": password})
	return "" if r.ok else err_pl(r)

func after_login() -> void:
	remote = {}
	known_remote = 0
	await fetch_remote()
	remote_loaded.emit()

# ---------------------------------------------------------------- zapis w chmurze
func fetch_remote() -> Dictionary:
	if not logged_in(): return {}
	var r := await req("/rest/v1/saves?select=data,game_day,updated_at,username&user_id=eq.%s" % user.id)
	if not r.ok or not (r.body is Array) or r.body.is_empty():
		remote = {}
		return {}
	var row: Dictionary = r.body[0]
	var st := Save.decode(str(row.data))
	var m: Dictionary = {}
	if not st.is_empty():
		m = {"name": st.airline.name, "day": U.game_date(st.t).day, "cash": st.cash, "fleet": st.fleet.size(), "state": st}
	remote = {"when": _parse_iso(str(row.updated_at)), "meta": m, "data": row.data}
	return remote

func _parse_iso(s: String) -> float:
	# "2026-12-10T19:48:39.215+00:00" -> ms
	var base := s.substr(0, 19)
	var ms := 0.0
	var dot := s.find(".")
	if dot > 0:
		var frac := ""
		for ch in s.substr(dot + 1):
			if ch >= "0" and ch <= "9": frac += ch
			else: break
		if frac != "": ms = float("0." + frac) * 1000.0
	return Time.get_unix_time_from_datetime_string(base) * 1000.0 + ms

## Czy zapis w chmurze jest nowszy niż to, co mamy na tym urządzeniu
func remote_newer() -> bool:
	if remote.is_empty() or remote.meta.is_empty(): return false
	var local := Save.meta("auto")
	if local.is_empty(): return true
	if known_remote and remote.when <= known_remote: return false
	return remote.when > float(local.get("when", 0)) + 5000

func remote_state() -> Dictionary:
	if remote.is_empty() or remote.meta.is_empty(): return {}
	known_remote = remote.when
	persist_sync()
	return remote.meta.state.duplicate(true)

## Wołane przy każdym autozapisie (wysyłka nie częściej niż co ~20 s)
func queue(now := false) -> void:
	if not logged_in() or not Game.has_game(): return
	pending = true
	persist_sync()
	var at := U.now_ms() + (0.0 if now else 20000.0)
	if _send_at > 0 and _send_at <= at: return
	_send_at = at

func flush() -> void:
	if not logged_in() or _sending or not pending: return
	var st: Dictionary = Game.s if Game.has_game() else Save.read("auto")
	if st.is_empty(): return
	_sending = true
	state = "sending"
	status_changed.emit()
	var now_iso := Time.get_datetime_string_from_system(true) + "Z"
	var body := {"user_id": user.id, "username": user.name, "data": Save.encode(st), "game_day": U.game_date(st.t).day, "updated_at": now_iso}
	var r := await req("/rest/v1/saves?on_conflict=user_id", HTTPClient.METHOD_POST, body, true, PackedStringArray(["Prefer: resolution=merge-duplicates,return=minimal"]))
	if r.ok:
		pending = false
		last_sync = U.now_ms()
		known_remote = _parse_iso(now_iso)
		state = "ok"
		remote = {}
	else:
		state = "offline" if r.offline else "error"
		last_err = str(r.get("msg", ""))
	_sending = false
	persist_sync()
	status_changed.emit()

func status_text() -> String:
	if not logged_in(): return ""
	match state:
		"sending": return "Wysyłanie…"
		"offline": return "Brak internetu – wyślę później."
		"error": return "Nie udało się wysłać – spróbuję ponownie."
	if pending: return "Czeka na wysłanie…"
	if last_sync:
		var dt := Time.get_datetime_dict_from_unix_time(int(last_sync / 1000) + _tz_offset())
		return "Zsynchronizowano o %02d:%02d." % [dt.hour, dt.minute]
	return "Gotowe."

func _tz_offset() -> int:
	return int(Time.get_time_zone_from_system().get("bias", 0)) * 60
