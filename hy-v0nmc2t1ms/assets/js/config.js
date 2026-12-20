/* =========================================================
   薅羊毛幸运大抽奖 · 配置（操作台与手机选桌页共用）
   ========================================================= */
window.LOTTERY_CONFIG = {
  // Supabase（与「精彩对联比比看」「颁奖典礼」共用同一个项目；需先在 SQL Editor 运行 supabase/lottery-seat-schema.sql）
  // 两项都留空 = 演示模式（选桌数据只存在本机浏览器，可单机彩排）
  SUPABASE_URL: "https://lgdplecfucuwajpfbnbc.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_f9yza_Yiqyg44m8ZntK2bw_oust_66t",

  // 手机选桌页的地址（二维码使用，会自动加上密钥 ?k=…）。文件夹名 hy-xxxx 是随机的，外人猜不到
  SEAT_URL: "https://lyjp2026.github.io/duilian-2027/hy-v0nmc2t1ms/seat/",

  // 手机选桌页的版本号：二维码链接会带上 &v=…，保证扫出来的是最新页面（不读手机里的旧缓存）
  // 每次运行「发布手机选桌页.bat」时自动更新，不需要手动修改
  SEAT_VERSION: "bdc26a5a",
};
