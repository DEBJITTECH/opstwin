import { useEffect, useState } from "react";
import AgentGuardrailView from "./components/AgentGuardrailView";
import ChaosSreView from "./components/ChaosSreView";
import FinOpsView from "./components/FinOpsView";
import Header from "./components/Header";
import PipelineView from "./components/PipelineView";

export default function App() {
  const [activeTab, setActiveTab] = useState("pipeline");
  const [learnMode, setLearnMode] = useState(true);
  const [telemetry, setTelemetry] = useState(null);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    let ws;
    let timer;
    let unmounted = false;

    const connect = () => {
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${window.location.host}/ws/telemetry`);
      ws.onmessage = (evt) => {
        const data = JSON.parse(evt.data);
        setTelemetry(data);
        if (data.deployed && data.status === "running") {
          setHistory((prev) => [
            ...prev.slice(-34),
            { cpu: data.cpu_percent || 0, mem: data.memory_mb || 0 },
          ]);
        }
      };
      ws.onclose = () => {
        if (!unmounted) {
          timer = setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      unmounted = true;
      clearTimeout(timer);
      if (ws) ws.close();
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        learnMode={learnMode}
        setLearnMode={setLearnMode}
        telemetry={telemetry}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "pipeline" && (
          <PipelineView
            learnMode={learnMode}
            onGoToChaos={() => setActiveTab("chaos")}
          />
        )}
        {activeTab === "chaos" && (
          <ChaosSreView
            learnMode={learnMode}
            telemetry={telemetry}
            history={history}
            onGoToPipeline={() => setActiveTab("pipeline")}
          />
        )}
        {activeTab === "finops" && (
          <FinOpsView learnMode={learnMode} telemetry={telemetry} />
        )}
        {activeTab === "mcp" && <AgentGuardrailView learnMode={learnMode} />}
      </main>
    </div>
  );
}
