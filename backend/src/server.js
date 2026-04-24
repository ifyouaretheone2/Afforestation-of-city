const express = require("express");
const cors = require("cors");
const fs = require("fs/promises");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "..", "data", "greenings.json");

app.use(cors());
app.use(express.json());

async function readData() {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === "ENOENT") {
      await writeData([]);
      return [];
    }
    throw error;
  }
}

async function writeData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function buildStats(items) {
  const totalArea = items.reduce((sum, item) => sum + Number(item.area || 0), 0);
  const byStatus = items.reduce((acc, item) => {
    const key = item.status || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return {
    total: items.length,
    totalArea,
    byStatus,
  };
}

app.get("/api/health", (_, res) => {
  res.json({ ok: true });
});

app.get("/api/greenings", async (req, res) => {
  const { district, status, keyword } = req.query;
  const all = await readData();

  const filtered = all.filter((item) => {
    const districtOk = district ? item.district === district : true;
    const statusOk = status ? item.status === status : true;
    const keywordOk = keyword
      ? [item.name, item.type, item.manager, item.notes]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(String(keyword).toLowerCase())
      : true;

    return districtOk && statusOk && keywordOk;
  });

  res.json(filtered);
});

app.get("/api/greenings/stats", async (_, res) => {
  const all = await readData();
  res.json(buildStats(all));
});

app.post("/api/greenings", async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.district) {
    return res.status(400).json({ message: "name and district are required" });
  }

  const all = await readData();
  const item = {
    id: Date.now().toString(),
    name: body.name,
    district: body.district,
    type: body.type || "街道绿地",
    area: Number(body.area || 0),
    status: body.status || "正常",
    lastMaintenance: body.lastMaintenance || "",
    manager: body.manager || "",
    notes: body.notes || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  all.push(item);
  await writeData(all);
  res.status(201).json(item);
});

app.put("/api/greenings/:id", async (req, res) => {
  const { id } = req.params;
  const all = await readData();
  const idx = all.findIndex((item) => item.id === id);

  if (idx === -1) {
    return res.status(404).json({ message: "record not found" });
  }

  const original = all[idx];
  const next = {
    ...original,
    ...req.body,
    area: Number(req.body?.area ?? original.area ?? 0),
    updatedAt: new Date().toISOString(),
  };

  all[idx] = next;
  await writeData(all);
  res.json(next);
});

app.delete("/api/greenings/:id", async (req, res) => {
  const { id } = req.params;
  const all = await readData();
  const next = all.filter((item) => item.id !== id);

  if (next.length === all.length) {
    return res.status(404).json({ message: "record not found" });
  }

  await writeData(next);
  res.status(204).send();
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
