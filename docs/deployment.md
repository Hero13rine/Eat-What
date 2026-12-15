# 部署

示例域名为 example.org。服务仅使用单进程内存保存房间，多个副本之间不会同步。网页依赖网络连接，支持在手机上添加到主屏幕。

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
