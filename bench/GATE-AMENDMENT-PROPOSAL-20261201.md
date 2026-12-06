# GATE AMENDMENT PROPOSAL — dual instrument for the light (studio) class
Filed: 2026-12-01, by FORGE, per Floody's ruling of 2026-12-01 (Q2, rail 6). Status: OPEN PROPOSAL — not adopted, not in force.

## Proposal
For bench jobs in the light class only — jobs whose work is HTTP posts to an already-resident service (e.g. the localgen studio on 7867) with no local model load by the job itself — the memory gate reads TWO instruments:
1. swap used % (the existing instrument), AND
2. memory_pressure system-wide free %.

The gate holds the job only when BOTH indicate pressure: swap above the line AND free % below its floor. A flat-or-falling swap reading with a healthy free % (the stale-accounting case: expanded swapfile, owners exited, pager reclaiming on its own schedule) does not hold a light-class job.

## Grounds (2026-12-01 evidence)
- 06:49–06:55 EST: swap used flat/falling 3,721 -> 3,713 -> 3,697 MB while memory_pressure read 92% free; the 17 GB Ollama model was unloaded (UNLOAD 200, process gone) and swap-used did not move — stale accounting in an expanded swapfile (total 5,120 MB), not live pressure. The studio rendered at 06:42 under worse weather.
- Floody's doctrine (ruling, 2026-12-01): the swap gate guards swap THRASH, not flat foreign residue.
- Floody's Q2 rails for any outside-the-runner light-class run: withdraw the filing first and verify gone (one fire, one record); stated window to the desk; watch reads swap + memory_pressure at start and mid-run; growing swap or falling free % converts to a hold on the spot; the vehicle change is reported to the desk in the open as a ruled change; scope is studio-class only — ComfyUI and heavy local loads keep their gates absolute.

## Scope fence
This proposal changes nothing for ComfyUI jobs, training, or any job that loads a model locally. Their gates remain absolute and single-instrument.
