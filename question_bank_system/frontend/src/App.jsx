import { useEffect, useMemo, useState } from "react";

const API = "http://127.0.0.1:8000";

const emptyBank = {
  primitive_categories: [],
  primitive_actions: [],
  scenarios: [],
  question_instances: [],
};

const emptyScenario = {
  id: "",
  name: "",
  domain: "",
  skill_level: "A2",
  action_ids: [],
  params_schema: [],
};

const emptyAction = {
  id: "",
  name: "",
  category_id: "B",
  m_level: 2,
  t_level: 2,
  e_level: 2,
  objective: "",
  metrics: [],
  params_schema: [],
};

const emptyInstance = {
  id: "",
  title: "",
  scenario_id: "",
  action_id: "",
  params: {},
  evaluation_focus: [],
  difficulty: "M2-T2-E2",
};

function linesToArray(text) {
  return text
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
}

function App() {
  const [bank, setBank] = useState(emptyBank);
  const [view, setView] = useState("library");
  const [flow, setFlow] = useState("scene-first");
  const [activeScenarioId, setActiveScenarioId] = useState("");
  const [activeActionId, setActiveActionId] = useState("");
  const [generateScenarioId, setGenerateScenarioId] = useState("");
  const [generateActionIds, setGenerateActionIds] = useState([]);
  const [paramInput, setParamInput] = useState("{}");
  const [generatedItem, setGeneratedItem] = useState(null);
  const [evaluation, setEvaluation] = useState(null);

  const [scenarioForm, setScenarioForm] = useState(emptyScenario);
  const [scenarioParamsText, setScenarioParamsText] = useState("[]");
  const [actionForm, setActionForm] = useState(emptyAction);
  const [actionParamsText, setActionParamsText] = useState("[]");
  const [actionMetricsText, setActionMetricsText] = useState("");
  const [instanceForm, setInstanceForm] = useState(emptyInstance);
  const [instanceParamsText, setInstanceParamsText] = useState("{}");
  const [instanceFocusText, setInstanceFocusText] = useState("");

  useEffect(() => {
    loadBank();
  }, []);

  const scenarios = bank.scenarios || [];
  const actions = bank.primitive_actions || [];
  const instances = bank.question_instances || [];
  const actionById = useMemo(() => Object.fromEntries(actions.map((a) => [a.id, a])), [actions]);
  const activeScenario = scenarios.find((s) => s.id === activeScenarioId);
  const activeAction = actions.find((a) => a.id === activeActionId);
  const matchingScenarios = activeActionId
    ? scenarios.filter((s) => (s.action_ids || []).includes(activeActionId))
    : [];
  const visibleInstances = instances.filter((q) => {
    const sceneOk = activeScenarioId ? q.scenario_id === activeScenarioId : true;
    const actionOk = activeActionId ? q.action_id === activeActionId : true;
    return sceneOk && actionOk;
  });

  async function loadBank() {
    const res = await fetch(`${API}/api/bank`);
    const data = await res.json();
    const next = { ...emptyBank, ...data };
    setBank(next);
    const scene = next.scenarios.find((s) => s.id === activeScenarioId) || next.scenarios[0];
    const action = next.primitive_actions.find((a) => a.id === activeActionId) || next.primitive_actions[0];
    setActiveScenarioId(scene?.id || "");
    setGenerateScenarioId((prev) => prev || scene?.id || "");
    setActiveActionId(action?.id || "");
    setScenarioForm(scene || emptyScenario);
    setScenarioParamsText(JSON.stringify(scene?.params_schema || [], null, 2));
    setActionForm(action || emptyAction);
    setActionParamsText(JSON.stringify(action?.params_schema || [], null, 2));
    setActionMetricsText((action?.metrics || []).join("\n"));
    setInstanceForm({ ...emptyInstance, scenario_id: scene?.id || "", action_id: action?.id || "" });
    if (scene) {
      setGenerateActionIds(scene.action_ids || []);
    }
  }

  async function saveBank(nextBank) {
    const normalized = { ...emptyBank, ...nextBank };
    await fetch(`${API}/api/bank`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalized),
    });
    setBank(normalized);
  }

  function selectScenario(id) {
    const scenario = scenarios.find((s) => s.id === id);
    setActiveScenarioId(id);
    setScenarioForm(scenario || emptyScenario);
    setScenarioParamsText(JSON.stringify(scenario?.params_schema || [], null, 2));
    setInstanceForm((prev) => ({ ...prev, scenario_id: id }));
  }

  function selectAction(id) {
    const action = actions.find((a) => a.id === id);
    setActiveActionId(id);
    setActionForm(action || emptyAction);
    setActionParamsText(JSON.stringify(action?.params_schema || [], null, 2));
    setActionMetricsText((action?.metrics || []).join("\n"));
    setInstanceForm((prev) => ({ ...prev, action_id: id }));
  }

  function toggleGeneratedAction(id) {
    setGenerateActionIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleScenarioAction(id) {
    setScenarioForm((prev) => ({
      ...prev,
      action_ids: prev.action_ids.includes(id) ? prev.action_ids.filter((x) => x !== id) : [...prev.action_ids, id],
    }));
  }

  async function saveScenario() {
    const params = JSON.parse(scenarioParamsText || "[]");
    const payload = { ...scenarioForm, params_schema: params };
    if (!payload.id || !payload.name) {
      alert("请填写场景ID和名称");
      return;
    }
    const exists = scenarios.some((s) => s.id === payload.id);
    const next = {
      ...bank,
      scenarios: exists ? scenarios.map((s) => (s.id === payload.id ? payload : s)) : [...scenarios, payload],
    };
    await saveBank(next);
    setActiveScenarioId(payload.id);
  }

  async function removeScenario(id) {
    if (!window.confirm("确认删除该场景及其题目实例？")) return;
    const next = {
      ...bank,
      scenarios: scenarios.filter((s) => s.id !== id),
      question_instances: instances.filter((q) => q.scenario_id !== id),
    };
    await saveBank(next);
    setActiveScenarioId(next.scenarios[0]?.id || "");
  }

  async function saveAction() {
    const params = JSON.parse(actionParamsText || "[]");
    const payload = {
      ...actionForm,
      m_level: Number(actionForm.m_level),
      t_level: Number(actionForm.t_level),
      e_level: Number(actionForm.e_level),
      metrics: linesToArray(actionMetricsText),
      params_schema: params,
    };
    if (!payload.id || !payload.name) {
      alert("请填写元动作ID和名称");
      return;
    }
    const exists = actions.some((a) => a.id === payload.id);
    const next = {
      ...bank,
      primitive_actions: exists ? actions.map((a) => (a.id === payload.id ? payload : a)) : [...actions, payload],
    };
    await saveBank(next);
    setActiveActionId(payload.id);
  }

  async function removeAction(id) {
    if (!window.confirm("确认删除该元动作、关联连线和题目实例？")) return;
    const next = {
      ...bank,
      primitive_actions: actions.filter((a) => a.id !== id),
      scenarios: scenarios.map((s) => ({ ...s, action_ids: (s.action_ids || []).filter((x) => x !== id) })),
      question_instances: instances.filter((q) => q.action_id !== id),
    };
    await saveBank(next);
    setActiveActionId(next.primitive_actions[0]?.id || "");
  }

  async function addInstance() {
    const params = JSON.parse(instanceParamsText || "{}");
    const payload = {
      ...instanceForm,
      params,
      evaluation_focus: linesToArray(instanceFocusText),
    };
    if (!payload.id || !payload.title || !payload.scenario_id || !payload.action_id) {
      alert("请填写题目ID、标题、场景和元动作");
      return;
    }
    const exists = instances.some((q) => q.id === payload.id);
    const next = {
      ...bank,
      question_instances: exists ? instances.map((q) => (q.id === payload.id ? payload : q)) : [...instances, payload],
    };
    await saveBank(next);
    setInstanceForm({ ...emptyInstance, scenario_id: payload.scenario_id, action_id: payload.action_id });
    setInstanceParamsText("{}");
    setInstanceFocusText("");
  }

  async function removeInstance(id) {
    const next = { ...bank, question_instances: instances.filter((q) => q.id !== id) };
    await saveBank(next);
  }

  function editInstance(instance) {
    setInstanceForm(instance);
    setInstanceParamsText(JSON.stringify(instance.params || {}, null, 2));
    setInstanceFocusText((instance.evaluation_focus || []).join("\n"));
  }

  async function generateItem() {
    const userParams = JSON.parse(paramInput || "{}");
    const scenarioId = flow === "scene-first" ? generateScenarioId : matchingScenarios[0]?.id;
    const actionIds = flow === "scene-first" ? generateActionIds : [activeActionId];
    if (!scenarioId || actionIds.length === 0) {
      alert("请先选择场景和元动作");
      return;
    }
    const res = await fetch(`${API}/api/generate-item`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario_id: scenarioId, action_ids: actionIds, user_params: userParams }),
    });
    setGeneratedItem(await res.json());
    setEvaluation(null);
  }

  async function evaluateItem() {
    if (!generatedItem) return;
    const res = await fetch(`${API}/api/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ generated_item: generatedItem }),
    });
    setEvaluation(await res.json());
  }

  function onGenerateScenarioChange(id) {
    const scene = scenarios.find((s) => s.id === id);
    setGenerateScenarioId(id);
    setGenerateActionIds(scene?.action_ids || []);
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <h1>具身智能题库生成与能力测评</h1>
          <p>场景库 / 元动作库 / 题目实例</p>
        </div>
        <div className="tabs">
          <button className={view === "library" ? "active" : ""} onClick={() => setView("library")}>库可视化</button>
          <button className={view === "generate" ? "active" : ""} onClick={() => setView("generate")}>题目生成</button>
          <button onClick={loadBank}>加载</button>
        </div>
      </header>

      {view === "generate" && (
        <section className="workbench">
          <div className="panel">
            <h2>生成流程</h2>
            <div className="segmented">
              <button className={flow === "scene-first" ? "active" : ""} onClick={() => setFlow("scene-first")}>场景到元动作</button>
              <button className={flow === "action-first" ? "active" : ""} onClick={() => setFlow("action-first")}>元动作到场景</button>
            </div>

            {flow === "scene-first" ? (
              <>
                <label>场景</label>
                <select value={generateScenarioId} onChange={(e) => onGenerateScenarioChange(e.target.value)}>
                  {scenarios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <div className="check-list">
                  {(scenarios.find((s) => s.id === generateScenarioId)?.action_ids || []).map((id) => (
                    <label key={id}>
                      <input type="checkbox" checked={generateActionIds.includes(id)} onChange={() => toggleGeneratedAction(id)} />
                      {actionById[id]?.name || id}
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <>
                <label>元动作</label>
                <select value={activeActionId} onChange={(e) => selectAction(e.target.value)}>
                  {actions.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <div className="instance-strip">
                  {matchingScenarios.map((s) => <span key={s.id}>{s.name}</span>)}
                </div>
              </>
            )}

            <label>参数覆盖 JSON</label>
            <textarea value={paramInput} onChange={(e) => setParamInput(e.target.value)} />
            <div className="actions-row">
              <button onClick={generateItem}>生成题目</button>
              <button className="secondary" onClick={evaluateItem}>测评示例</button>
            </div>
          </div>

          <div className="panel wide">
            <h2>输出</h2>
            {generatedItem ? <pre>{JSON.stringify(generatedItem, null, 2)}</pre> : <div className="empty">尚未生成题目</div>}
            {evaluation && <pre>{JSON.stringify(evaluation, null, 2)}</pre>}
          </div>
        </section>
      )}

      {view === "library" && (
        <>
          <section className="graph-board">
            <svg className="link-layer" viewBox={`0 0 1000 ${Math.max(scenarios.length, actions.length) * 76 + 24}`} preserveAspectRatio="none">
              {(activeScenario?.action_ids || []).map((id) => {
                const actionIndex = actions.findIndex((a) => a.id === id);
                const sceneIndex = scenarios.findIndex((s) => s.id === activeScenarioId);
                if (actionIndex < 0 || sceneIndex < 0) return null;
                return (
                  <line
                    key={id}
                    x1="260"
                    y1={sceneIndex * 76 + 38}
                    x2="740"
                    y2={actionIndex * 76 + 38}
                    stroke="#23745a"
                    strokeWidth="3"
                  />
                );
              })}
            </svg>

            <div className="node-column">
              <h2>场景库</h2>
              {scenarios.map((s) => (
                <button key={s.id} className={`node ${s.id === activeScenarioId ? "selected" : ""}`} onClick={() => selectScenario(s.id)}>
                  <strong>{s.name}</strong>
                  <span>{s.domain} / {s.skill_level}</span>
                </button>
              ))}
            </div>

            <div className="node-column right">
              <h2>元动作库</h2>
              {actions.map((a) => {
                const linked = (activeScenario?.action_ids || []).includes(a.id);
                return (
                  <button key={a.id} className={`node ${a.id === activeActionId ? "selected" : ""} ${linked ? "linked" : ""}`} onClick={() => selectAction(a.id)}>
                    <strong>{a.name}</strong>
                    <span>M{a.m_level} / T{a.t_level} / E{a.e_level}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="workbench">
            <div className="panel">
              <h2>场景编辑</h2>
              <input placeholder="场景ID" value={scenarioForm.id} onChange={(e) => setScenarioForm((p) => ({ ...p, id: e.target.value }))} />
              <input placeholder="场景名称" value={scenarioForm.name} onChange={(e) => setScenarioForm((p) => ({ ...p, name: e.target.value }))} />
              <input placeholder="领域，例如物流包装" value={scenarioForm.domain} onChange={(e) => setScenarioForm((p) => ({ ...p, domain: e.target.value }))} />
              <select value={scenarioForm.skill_level} onChange={(e) => setScenarioForm((p) => ({ ...p, skill_level: e.target.value }))}>
                {["A1", "A2", "A3", "A4", "A5"].map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
              <div className="check-list">
                {actions.map((a) => (
                  <label key={a.id}>
                    <input type="checkbox" checked={(scenarioForm.action_ids || []).includes(a.id)} onChange={() => toggleScenarioAction(a.id)} />
                    {a.name}
                  </label>
                ))}
              </div>
              <textarea value={scenarioParamsText} onChange={(e) => setScenarioParamsText(e.target.value)} />
              <div className="actions-row">
                <button onClick={saveScenario}>保存场景</button>
                <button onClick={() => { setScenarioForm(emptyScenario); setScenarioParamsText("[]"); }}>新建</button>
                {activeScenarioId && <button className="danger" onClick={() => removeScenario(activeScenarioId)}>删除</button>}
              </div>
            </div>

            <div className="panel">
              <h2>元动作编辑</h2>
              <input placeholder="元动作ID" value={actionForm.id} onChange={(e) => setActionForm((p) => ({ ...p, id: e.target.value }))} />
              <input placeholder="元动作名称" value={actionForm.name} onChange={(e) => setActionForm((p) => ({ ...p, name: e.target.value }))} />
              <select value={actionForm.category_id} onChange={(e) => setActionForm((p) => ({ ...p, category_id: e.target.value }))}>
                {bank.primitive_categories.map((c) => <option key={c.id} value={c.id}>{c.id} - {c.name}</option>)}
              </select>
              <div className="level-grid">
                {["m_level", "t_level", "e_level"].map((key) => (
                  <label key={key}>
                    {key[0].toUpperCase()}
                    <input type="number" min="1" max="5" value={actionForm[key]} onChange={(e) => setActionForm((p) => ({ ...p, [key]: e.target.value }))} />
                  </label>
                ))}
              </div>
              <textarea placeholder="动作目标" value={actionForm.objective} onChange={(e) => setActionForm((p) => ({ ...p, objective: e.target.value }))} />
              <textarea placeholder="测评指标，每行一条" value={actionMetricsText} onChange={(e) => setActionMetricsText(e.target.value)} />
              <textarea value={actionParamsText} onChange={(e) => setActionParamsText(e.target.value)} />
              <div className="actions-row">
                <button onClick={saveAction}>保存元动作</button>
                <button onClick={() => { setActionForm(emptyAction); setActionParamsText("[]"); setActionMetricsText(""); }}>新建</button>
                {activeActionId && <button className="danger" onClick={() => removeAction(activeActionId)}>删除</button>}
              </div>
            </div>
          </section>

          <section className="workbench">
            <div className="panel">
              <h2>题目实例编辑</h2>
              <select value={instanceForm.scenario_id} onChange={(e) => setInstanceForm((p) => ({ ...p, scenario_id: e.target.value }))}>
                <option value="">选择场景</option>
                {scenarios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select value={instanceForm.action_id} onChange={(e) => setInstanceForm((p) => ({ ...p, action_id: e.target.value }))}>
                <option value="">选择元动作</option>
                {actions.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <input placeholder="题目ID" value={instanceForm.id} onChange={(e) => setInstanceForm((p) => ({ ...p, id: e.target.value }))} />
              <input placeholder="题目标题" value={instanceForm.title} onChange={(e) => setInstanceForm((p) => ({ ...p, title: e.target.value }))} />
              <input placeholder="难度，例如 M3-T4-E2" value={instanceForm.difficulty} onChange={(e) => setInstanceForm((p) => ({ ...p, difficulty: e.target.value }))} />
              <textarea value={instanceParamsText} onChange={(e) => setInstanceParamsText(e.target.value)} />
              <textarea placeholder="测评指标，每行一条" value={instanceFocusText} onChange={(e) => setInstanceFocusText(e.target.value)} />
              <div className="actions-row">
                <button onClick={addInstance}>保存题目实例</button>
                <button onClick={() => { setInstanceForm({ ...emptyInstance, scenario_id: activeScenarioId, action_id: activeActionId }); setInstanceParamsText("{}"); setInstanceFocusText(""); }}>新建</button>
              </div>
            </div>

            <div className="panel wide">
              <h2>实例列表</h2>
              <div className="instance-list">
                {visibleInstances.map((q) => (
                  <article key={q.id} className="instance-row">
                    <div>
                      <strong>{q.title}</strong>
                      <span>{q.id} / {q.scenario_id} / {actionById[q.action_id]?.name || q.action_id}</span>
                    </div>
                    <div className="actions-row compact">
                      <button onClick={() => editInstance(q)}>编辑</button>
                      <button className="danger" onClick={() => removeInstance(q.id)}>删除</button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

export default App;
