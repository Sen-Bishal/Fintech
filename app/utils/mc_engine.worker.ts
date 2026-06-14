import { runSimulation, runGridSweep, runAutoSolver, SimConfig, SweepRequest, SolverRequest } from "./mc_engine";

addEventListener("message", (event: MessageEvent) => {
  const { type, payload } = event.data;

  try {
    if (type === "RUN_SIMULATION") {
      const results = runSimulation(payload as SimConfig);
      postMessage({ type: "SIMULATION_SUCCESS", results });
    } else if (type === "RUN_SWEEP") {
      const results = runGridSweep(payload as SweepRequest);
      postMessage({ type: "SWEEP_SUCCESS", results });
    } else if (type === "RUN_SOLVE") {
      const results = runAutoSolver(payload as SolverRequest);
      postMessage({ type: "SOLVE_SUCCESS", results });
    }
  } catch (error: any) {
    postMessage({ type: "ERROR", error: error.message || String(error) });
  }
});
