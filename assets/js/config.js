/* =========================================================
   精彩对联比比看 · 配置文件（部署前只需要改这里）
   ========================================================= */
window.APP_CONFIG = {
  // Supabase 项目信息：控制台 → Project Settings → API
  // 两项都留空 = 演示模式（数据只存在本机浏览器，可单机彩排）
  SUPABASE_URL: "https://lgdplecfucuwajpfbnbc.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_f9yza_Yiqyg44m8ZntK2bw_oust_66t",

  // 网站公网地址（二维码用），例如 "https://duilian-2027.netlify.app"
  // 留空 = 自动使用当前网址
  PUBLIC_BASE_URL: "https://lyjp2026.github.io/duilian-2027",

  // 自动日语意译（可选）：部署 supabase/functions/translate 后设为 true
  AUTO_TRANSLATE: false,

  // 获胜大门上的 Logo 图片（放到 assets/img/ 下）。找不到图片时显示文字 Logo
  LOGO_URL: "../assets/img/cybozu-logo.png",
  LOGO_TEXT: "cybozu",

  // 大门金色屋瓦上的文字（留空 = 不显示）
  ROOF_TEXT: "才望子中国",

  // 活动名称（显示在大屏左上角）
  EVENT_NAME: "才望子2027年会 · 羊年大吉",
};
