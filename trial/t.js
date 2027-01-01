/* 신입 플래너 프리미팅 체험 표시 (/trial/)
   진행표에서 연 링크(?trial=아이디)로 들어오면, 같은 탭에서 머무는 동안(sessionStorage) 체험 중으로 본다.
   - MBTrial.tag(제목)  : 체험 중이면 메일 제목 앞에 [체험] 을 붙인다 (실제 고객 메일과 구분)
   - MBTrial.done(단계) : 진행표에 그 단계 완료를 기록하고, 화면 위에 「진행표로」 안내를 띄운다
   다른 탭·다른 사람이 연 같은 페이지는 영향을 받지 않는다. */
(function () {
  var K = "mb-trial", id = "";
  try {
    var q = new URLSearchParams(location.search).get("trial");
    if (q && /^[a-z0-9]{8,16}$/.test(q)) { id = q; sessionStorage.setItem(K, q); }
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
    on: !!id,
    tag: function (s) { return id ? "[체험] " + s : s; },
    done: function (step) {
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
