(() => {
  try {
    const stored = window.localStorage.getItem("harnessify:theme");
    const preference = stored === "light" || stored === "system" ? stored : "dark";
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const dark = preference === "dark" || (preference === "system" && systemDark);
    document.documentElement.classList.toggle("dark", dark);
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute("content", dark ? "#000000" : "#ffffff");
    }
  } catch {}
})();
