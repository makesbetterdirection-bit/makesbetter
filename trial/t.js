/* 신입 플래너 프리미팅 체험 표시 (/trial/) + PRE 미팅 한 링크 진행(/pre/) 연결
   1) ?trial=아이디 : 체험 진행표에서 연 링크. 같은 탭 동안 메일 제목 앞에 [체험], 제출 시 진행표에 기록.
   2) ?pre=embed    : /pre/ 화면 안(iframe)에서 연 금융 IQ·베이직. 메일은 평소 그대로, 제출하면 바깥 화면에 완료를 알림.
   - MBTrial.tag(제목)  : 체험 중일 때만 [체험] 을 붙인다
   - MBTrial.done(단계) : 체험이면 진행표에 기록, PRE 이면 바깥 화면에 알림 */
(function () {
  var K = "mb-trial", KE = "mb-pre-embed", id = "", emb = false;
  try {
    var sp = new URLSearchParams(location.search), q = sp.get("trial");
    if (sp.get("pre") === "embed" && window.parent !== window) { emb = true; sessionStorage.setItem(KE, "1"); }
    else if (q && /^[a-z0-9]{8,16}$/.test(q)) { id = q; sessionStorage.setItem(K, q); }
    else if (sessionStorage.getItem(KE) === "1" && window.parent !== window) { emb = true; }
    else { id = sessionStorage.getItem(K) || ""; }
  } catch (e) {}
  var home = "/trial/?trial=" + id;

  function toast() {
    if (!document.body || document.getElementById("mbTrialToast")) return;
    var a = document.createElement("a");
    a.id = "mbTrialToast"; a.href = home;
    a.setAttribute("style", "position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147483000;" +
      "display:flex;align-items:center;gap:10px;max-width:calc(100% - 32px);padding:11px 16px 11px 14px;border-radius:999px;" +
      "background:#14161C;color:#F4F0EC;font:500 14px/1.3 'Pretendard Variable',Pretendard,-apple-system,'Apple SD Gothic Neo',sans-serif;" +
      "letter-spacing:-.01em;text-decoration:none;box-shadow:0 8px 24px rgba(20,22,28,.28);white-space:nowrap");
    a.innerHTML = '<span style="width:7px;height:7px;border-radius:50%;background:#C21A22;flex:none"></span>' +
      '<span>체험 진행표에 기록했어요</span><span style="opacity:.7">진행표로 ›</span>';
    document.body.appendChild(a);
  }

  window.MBTrial = {
    id: id,
    on: !!id || emb,
    embed: emb,
    tag: function (s) { return id ? "[체험] " + s : s; },
    done: function (step) {
      if (emb) { try { window.parent.postMessage({ mbPre: "done", step: step }, location.origin); } catch (e) {} return; }
      if (!id) return;
      try {
        fetch("/api/trial", { method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
          body: JSON.stringify({ op: "done", id: id, step: step }) })
          .then(function (r) { return r.json(); })
          .then(function (j) { if (j && j.ok) setTimeout(toast, 600); })
          .catch(function () {});
      } catch (e) {}
    }
  };
})();
