# ET Bench - 题库生成与能力测评 Demo

## 目录
- `backend/` FastAPI 后端
- `frontend/` React + Vite 前端

## 启动后端
```bash
cd backend
conda activate etbench
pip install -r requirements.txt  # 首次启动
uvicorn app.main:app --reload --port 8000
```

## 启动前端
```bash
cd frontend
conda activate etbench
npm install  # 首次启动
npm run dev
```
打开浏览器访问 `http://127.0.0.1:5173`

## 已实现功能
- 两层题库：基础能力题库 + 场景题库
- 双向选择流程：
  - 自上而下：场景 -> 关联基础能力 -> 生成题目
  - 自下而上：基础能力 -> 匹配场景 -> 生成题目
- 场景/能力映射关系查询
- 题目参数支持：用户输入 JSON 或随机采样
- 示例测评：
  - 三维基础能力评分（M/T/E）
  - 六维任务雷达评分
  - 岗位技能等级 A1-A5 推断
- 题库编辑器：加载、修改、保存 JSON 题库

## 主要后端接口
- `GET /api/bank` 读取题库
- `PUT /api/bank` 保存题库
- `GET /api/paths/by-scenario/{scenario_id}`
- `GET /api/paths/by-ability/{ability_id}`
- `POST /api/generate-item`
- `POST /api/evaluate`
