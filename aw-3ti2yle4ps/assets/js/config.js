/* =========================================================
   才望子年度颁奖典礼 · 配置（操作台与手机投票页共用）
   ========================================================= */
window.AWARD_CONFIG = {
  // Supabase（与「精彩对联比比看」共用同一个项目；需先在 SQL Editor 运行 supabase/award-schema.sql）
  // 两项都留空 = 演示模式（投票数据只存在本机浏览器，可单机彩排）
  // ★运行 SQL 之后，把下面两行改成：
  //   SUPABASE_URL: "https://lgdplecfucuwajpfbnbc.supabase.co",
  //   SUPABASE_ANON_KEY: "sb_publishable_f9yza_Yiqyg44m8ZntK2bw_oust_66t",
  SUPABASE_URL: "https://lgdplecfucuwajpfbnbc.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_f9yza_Yiqyg44m8ZntK2bw_oust_66t",

  // 手机投票页的地址（大屏二维码使用，会自动加上每次投票的一次性密钥 ?k=…）。
  // 文件夹名 aw-xxxx 是随机的，外人猜不到；也可以在操作台「设置」里修改
  VOTE_URL: "https://lyjp2026.github.io/duilian-2027/aw-3ti2yle4ps/vote/",

  // 默认获奖年度（操作台可切换）
  DEFAULT_YEAR: "2026",

  // 主持人 PIN 的默认值（与 award-schema.sql 最后一行一致；操作台里也可修改）
  DEFAULT_PIN: "",
};
