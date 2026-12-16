# 部署

示例域名为 example.org。服务仅使用单进程内存保存房间，多个副本之间不会同步。饭局和首次打开需要网络连接，离线准备完成后可在本机选餐。

```sh
docker build -t eat-what .
docker run -d --name eat-what --restart unless-stopped \
  --read-only --cap-drop ALL --security-opt no-new-privileges \
  --memory 256m --pids-limit 64 -p 127.0.0.1:14321:4321 \
  -e PUBLIC_ORIGIN=https://example.org eat-what
```

在现有 HTTPS 站点中加入下列配置。PUBLIC_ORIGIN 填协议和域名，不含路径或末尾斜线。反向代理保留 Host，去掉 /eat/ 前缀。保留浏览器发送的 Origin 供服务端核对。

```nginx
location = /eat { return 308 /eat/; }
location ^~ /eat/ {
    client_max_body_size 128k;
    proxy_pass http://127.0.0.1:14321/;
    proxy_set_header Host $host;
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    access_log off;
}
```

上线前对创建房间和 API 请求设置适合站点的限流，避免在访问日志里记录房间链接。备份配置，执行 `nginx -t` 后再重载。确认页面、图标和菜单正常，通过两个独立会话验证创建、加入、同步和退出。回滚时先恢复旧代理配置，检查并重载后再停止新容器。

## 离线资源和升级

1.0 起，Node 在启动时读取公开页面、脚本、样式、图标和图片，生成带 SHA-256 摘要的 `sw.js`。替换静态文件后需重启服务。代理须原样提供这些文件，禁止插入代码或重写内容。检查 `/eat/sw.js` 返回 JavaScript 和 `Cache-Control: no-cache`。注册范围相对页面，正式站仅覆盖 `/eat/`。

每次安装先把全部资源写入以应用、范围、内容摘要命名的独立缓存。任何一项校验失败时旧版仍可用。新版本激活后只清理同一范围的旧离线资源。网络接口、私人照片和就餐记录均不进入此缓存。切换服务前告知用户临时饭局会结束。

同样支持离线功能的版本可以直接切换镜像。回滚到 0.9.0 等没有离线脚本的版本时，需在该版的独立发布副本中把 [retire-worker.js](../scripts/retire-worker.js) 作为 `public/sw.js` 一起构建和发布。确保原来的脚本 URL 仍返回该脚本，让联网客户端下次检查更新时注销旧注册。脚本只删除本应用对应的离线资源，不清理菜单、照片或其他站点数据。验证时先打开支持离线的版本，再切换到回退版并检查注册已注销，重新打开确认旧页面可用。
