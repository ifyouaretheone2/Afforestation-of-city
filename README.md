## 城市绿化管理系统（小体量 / 无数据库）

技术栈：**Node.js + Express（后端）**、**Vue3 + Vite（前端）**  
数据存储：**本地 JSON 文件**（不使用数据库）

### 功能
- **绿化点位管理**：新增 / 编辑 / 删除 / 列表
- **筛选查询**：按片区、状态、关键字
- **统计**：点位总数、总面积、正常数量（前端即时统计）

### 目录结构
- `backend/`：后端服务（REST API）
- `frontend/`：前端页面
- `backend/data/greenings.json`：数据文件（你可以直接备份/迁移这个文件）

### 启动方式（开发）
先启动后端：

```bash
cd backend
npm run dev
```

再启动前端：

```bash
cd frontend
npm run dev
```

浏览器打开 Vite 提示的地址（通常是 `http://localhost:5173`）。

### 后端接口（REST）
基地址：`http://localhost:3000`

- `GET /api/health`：健康检查
- `GET /api/greenings`：列表（支持 query：`district`、`status`、`keyword`）
- `GET /api/greenings/stats`：统计（后端统计：总数/总面积/按状态聚合）
- `POST /api/greenings`：新增
- `PUT /api/greenings/:id`：编辑
- `DELETE /api/greenings/:id`：删除

### 数据说明（不使用数据库）
- 所有数据都落在 `backend/data/greenings.json`
- 你也可以把该文件放到网盘/共享盘实现简单协作（注意并发写入冲突）

### 生产构建（前端）

```bash
cd frontend
npm run build
```

会输出到 `frontend/dist/`。

