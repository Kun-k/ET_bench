from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "question_bank.json"

app = FastAPI(title="Embodied Benchmark Builder", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class GenerateRequest(BaseModel):
    scenario_id: str
    action_ids: list[str] = Field(default_factory=list)
    ability_ids: list[str] = Field(default_factory=list)
    user_params: dict[str, Any] = Field(default_factory=dict)


class EvaluateRequest(BaseModel):
    generated_item: dict[str, Any]


def normalize_bank(bank: dict[str, Any]) -> dict[str, Any]:
    """Keep old demo data readable while exposing the new scene-action tree."""
    bank.setdefault("primitive_categories", [])
    bank.setdefault("primitive_actions", [])
    bank.setdefault("scenarios", [])
    bank.setdefault("question_instances", [])

    if not bank["primitive_actions"] and bank.get("basic_categories"):
        for category in bank["basic_categories"]:
            bank["primitive_categories"].append(
                {"id": category["id"], "name": category["name"], "description": ""}
            )
            for ability in category.get("abilities", []):
                bank["primitive_actions"].append(
                    {
                        "id": ability["id"],
                        "name": ability["name"],
                        "category_id": category["id"],
                        "m_level": ability.get("m_level", 1),
                        "t_level": ability.get("t_level", 1),
                        "e_level": ability.get("e_level", 1),
                        "metrics": ability.get("metrics", []),
                        "params_schema": [],
                    }
                )

    for scenario in bank["scenarios"]:
        if "action_ids" not in scenario:
            scenario["action_ids"] = scenario.get("ability_ids", [])

    if not bank["question_instances"] and bank.get("question_templates"):
        for template in bank["question_templates"]:
            action_ids = template.get("action_ids") or template.get("ability_ids", [])
            for action_id in action_ids[:1]:
                bank["question_instances"].append(
                    {
                        "id": template["id"],
                        "title": template["title"],
                        "scenario_id": template["scenario_id"],
                        "action_id": action_id,
                        "params": template.get("params", {}),
                        "evaluation_focus": template.get("evaluation_focus", []),
                        "difficulty": template.get("difficulty", "中"),
                    }
                )

    return bank


def load_bank() -> dict[str, Any]:
    if not DATA_FILE.exists():
        return normalize_bank({})
    return normalize_bank(json.loads(DATA_FILE.read_text(encoding="utf-8-sig")))


def save_bank(bank: dict[str, Any]) -> None:
    normalized = normalize_bank(bank)
    DATA_FILE.write_text(json.dumps(normalized, ensure_ascii=False, indent=2), encoding="utf-8")


def action_index(bank: dict[str, Any]) -> dict[str, dict[str, Any]]:
    categories = {c["id"]: c for c in bank.get("primitive_categories", [])}
    out: dict[str, dict[str, Any]] = {}
    for action in bank.get("primitive_actions", []):
        category = categories.get(action.get("category_id"), {})
        out[action["id"]] = {
            **action,
            "category_name": category.get("name", action.get("category_id", "")),
        }
    return out


def sample_param(rule: dict[str, Any]) -> Any:
    p_type = rule["type"]
    if p_type == "int":
        return random.randint(rule["min"], rule["max"])
    if p_type == "float":
        return round(random.uniform(rule["min"], rule["max"]), 3)
    if p_type == "enum":
        return random.choice(rule["choices"])
    if p_type == "bool":
        return random.choice([True, False])
    return None


def sample_params(schema: list[dict[str, Any]], user_params: dict[str, Any]) -> dict[str, Any]:
    params: dict[str, Any] = {}
    for rule in schema:
        key = rule["key"]
        params[key] = user_params[key] if key in user_params else sample_param(rule)
    return params


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/bank")
def get_bank() -> dict[str, Any]:
    return load_bank()


@app.put("/api/bank")
def put_bank(payload: dict[str, Any]) -> dict[str, str]:
    save_bank(payload)
    return {"message": "saved"}


@app.get("/api/paths/by-scenario/{scenario_id}")
def by_scenario(scenario_id: str) -> dict[str, Any]:
    bank = load_bank()
    idx = action_index(bank)
    scenario = next((s for s in bank["scenarios"] if s["id"] == scenario_id), None)
    if not scenario:
        raise HTTPException(status_code=404, detail="scenario not found")
    actions = [idx[a] for a in scenario.get("action_ids", []) if a in idx]
    return {"scenario": scenario, "actions": actions, "abilities": actions}


@app.get("/api/paths/by-action/{action_id}")
def by_action(action_id: str) -> dict[str, Any]:
    bank = load_bank()
    idx = action_index(bank)
    action = idx.get(action_id)
    if not action:
        raise HTTPException(status_code=404, detail="action not found")
    scenarios = [s for s in bank["scenarios"] if action_id in s.get("action_ids", [])]
    instances = [q for q in bank["question_instances"] if q.get("action_id") == action_id]
    return {"action": action, "scenarios": scenarios, "question_instances": instances}


@app.get("/api/paths/by-ability/{ability_id}")
def by_ability(ability_id: str) -> dict[str, Any]:
    result = by_action(ability_id)
    return {
        "ability": result["action"],
        "action": result["action"],
        "scenarios": result["scenarios"],
        "question_instances": result["question_instances"],
    }


@app.post("/api/generate-item")
def generate_item(req: GenerateRequest) -> dict[str, Any]:
    bank = load_bank()
    idx = action_index(bank)
    scenario = next((s for s in bank["scenarios"] if s["id"] == req.scenario_id), None)
    if not scenario:
        raise HTTPException(status_code=404, detail="scenario not found")

    requested_ids = req.action_ids or req.ability_ids
    scene_action_ids = scenario.get("action_ids", [])
    valid_action_ids = [aid for aid in requested_ids if aid in scene_action_ids and aid in idx]
    if not valid_action_ids:
        raise HTTPException(status_code=400, detail="no valid primitive action selected")

    scenario_params = sample_params(scenario.get("params_schema", []), req.user_params)
    action_items = []
    for action_id in valid_action_ids:
        action = idx[action_id]
        action_items.append(
            {
                "action": action,
                "params": sample_params(action.get("params_schema", []), req.user_params),
                "candidate_instances": [
                    q
                    for q in bank.get("question_instances", [])
                    if q.get("scenario_id") == scenario["id"] and q.get("action_id") == action_id
                ][:3],
            }
        )

    action_names = "、".join([idx[aid]["name"] for aid in valid_action_ids])
    return {
        "id": f"item_{random.randint(100000, 999999)}",
        "scenario": {"id": scenario["id"], "name": scenario["name"], "domain": scenario["domain"]},
        "actions": [idx[aid] for aid in valid_action_ids],
        "abilities": [idx[aid] for aid in valid_action_ids],
        "scenario_params": scenario_params,
        "action_items": action_items,
        "prompt": f"在“{scenario['name']}”宏观场景中，完成元动作测试：{action_names}。",
    }


@app.post("/api/evaluate")
def evaluate(req: EvaluateRequest) -> dict[str, Any]:
    item = req.generated_item
    actions = item.get("actions") or item.get("abilities") or []
    if not actions:
        raise HTTPException(status_code=400, detail="generated item missing actions")

    m_score = round(sum(a.get("m_level", 1) for a in actions) / len(actions) * 20, 1)
    t_score = round(sum(a.get("t_level", 1) for a in actions) / len(actions) * 20, 1)
    e_score = round(sum(a.get("e_level", 1) for a in actions) / len(actions) * 20, 1)

    radar = {
        "任务完成效率": round(random.uniform(60, 95), 1),
        "泛化迁移能力": round(min(100, t_score + random.uniform(0, 15)), 1),
        "资源利用效率": round(random.uniform(50, 90), 1),
        "系统鲁棒性": round(min(100, e_score + random.uniform(0, 15)), 1),
        "长程规划能力": round(random.uniform(55, 92), 1),
        "安全可信程度": round(random.uniform(65, 98), 1),
    }

    avg = round((m_score + t_score + e_score + sum(radar.values()) / len(radar)) / 4, 1)
    if avg >= 85:
        level = "A5(专家)"
    elif avg >= 75:
        level = "A4(高级)"
    elif avg >= 65:
        level = "A3(中级)"
    elif avg >= 55:
        level = "A2(初级)"
    else:
        level = "A1(学徒)"

    return {
        "item_id": item.get("id"),
        "base_cube": {"M": m_score, "T": t_score, "E": e_score},
        "radar": radar,
        "job_skill_level": level,
        "overall": avg,
    }
