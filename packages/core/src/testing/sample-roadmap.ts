import type { RoadmapFile } from "../domain/roadmap";

export const SAMPLE_ROADMAP_GPU_TOML = `format_version = 1
id = "gpu-engineer"
title = "GPU engineer"
goal = "Write and profile fast GPU kernels"

[[nodes]]
id = "cpp-basics"
title = "C++ basics"
kind = "course"
ref = "cpp-basics"
requires = []
lane = "foundations"
hours = 20

[[nodes]]
id = "memory"
title = "Memory model"
kind = "course"
ref = "cpp-memory"
requires = ["cpp-basics"]
lane = "foundations"
hours = 15

[[nodes]]
id = "cuda-basics"
title = "CUDA basics"
kind = "course"
ref = "cuda-basics"
requires = ["memory"]
lane = "gpu"
hours = 30

[[nodes]]
id = "first-kernel-project"
title = "Ship a kernel"
kind = "milestone"
requires = ["cuda-basics"]
lane = "projects"
`;

export const SAMPLE_ROADMAP_CYCLIC_TOML = `format_version = 1
id = "cyclic-graph"
title = "Cyclic Roadmap"
goal = "Demonstrate cycle detection"

[[nodes]]
id = "cpp-basics"
title = "C++ basics"
kind = "course"
ref = "cpp-basics"
requires = ["cuda-basics"]

[[nodes]]
id = "memory"
title = "Memory model"
kind = "course"
ref = "cpp-memory"
requires = ["cpp-basics"]

[[nodes]]
id = "cuda-basics"
title = "CUDA basics"
kind = "course"
ref = "cuda-basics"
requires = ["memory"]
`;

export const SAMPLE_ROADMAP_DIAMOND_TOML = `format_version = 1
id = "parallel-tracks"
title = "Parallel Tracks"
goal = "Learn parallel computation branches"

[[nodes]]
id = "foundations"
title = "Foundations"
kind = "course"
ref = "foundations"
requires = []

[[nodes]]
id = "algebra"
title = "Linear Algebra"
kind = "course"
ref = "algebra"
requires = ["foundations"]

[[nodes]]
id = "concurrency"
title = "Concurrency"
kind = "course"
ref = "concurrency"
requires = ["foundations"]

[[nodes]]
id = "ml-systems"
title = "ML Systems"
kind = "course"
ref = "ml-systems"
requires = ["algebra", "concurrency"]
`;

export const SAMPLE_ROADMAP_GPU: RoadmapFile = {
  format_version: 1,
  id: "gpu-engineer",
  title: "GPU engineer",
  goal: "Write and profile fast GPU kernels",
  nodes: [
    {
      id: "cpp-basics",
      title: "C++ basics",
      kind: "course",
      ref: "cpp-basics",
      requires: [],
      lane: "foundations",
      hours: 20,
    },
    {
      id: "memory",
      title: "Memory model",
      kind: "course",
      ref: "cpp-memory",
      requires: ["cpp-basics"],
      lane: "foundations",
      hours: 15,
    },
    {
      id: "cuda-basics",
      title: "CUDA basics",
      kind: "course",
      ref: "cuda-basics",
      requires: ["memory"],
      lane: "gpu",
      hours: 30,
    },
    {
      id: "first-kernel-project",
      title: "Ship a kernel",
      kind: "milestone",
      requires: ["cuda-basics"],
      lane: "projects",
    },
  ],
};
