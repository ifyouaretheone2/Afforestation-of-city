const express = require("express");
const cors = require("cors");
const fs = require("fs/promises");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const GREENINGS_FILE = path.join(__dirname, "..", "data", "greenings.json");
const WORKORDERS_FILE = path.join(__dirname, "..", "data", "workorders.json");

app.use(cors());
app.use(express.json());

async function readData(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === "ENOENT") {
      await writeData(filePath, []);
      return [];
    }
    throw error;
  }
}

async function writeData(filePath, data) {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

async function readGreenings() {
  return readData(GREENINGS_FILE);
}

async function writeGreenings(data) {
  return writeData(GREENINGS_FILE, data);
}

async function readWorkorders() {
  return readData(WORKORDERS_FILE);
}

async function writeWorkorders(data) {
  return writeData(WORKORDERS_FILE, data);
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
  const all = await readGreenings();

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
  const all = await readGreenings();
  res.json(buildStats(all));
});

app.post("/api/greenings", async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.district) {
    return res.status(400).json({ message: "name and district are required" });
  }

  const all = await readGreenings();
  const item = {
    id: Date.now().toString(),
    name: body.name,
    district: body.district,
    type: body.type || "街道绿地",
    area: Number(body.area || 0),
    status: body.status || "正常",
    lastMaintenance: body.lastMaintenance || "",
    manager: body.manager || "",
    lat: body.lat !== undefined && body.lat !== null ? Number(body.lat) : null,
    lng: body.lng !== undefined && body.lng !== null ? Number(body.lng) : null,
    notes: body.notes || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  all.push(item);
  await writeGreenings(all);
  res.status(201).json(item);
});

app.put("/api/greenings/:id", async (req, res) => {
  const { id } = req.params;
  const all = await readGreenings();
  const idx = all.findIndex((item) => item.id === id);

  if (idx === -1) {
    return res.status(404).json({ message: "record not found" });
  }

  const original = all[idx];
  const next = {
    ...original,
    ...req.body,
    area: Number(req.body?.area ?? original.area ?? 0),
    lat: req.body.lat !== undefined ? (req.body.lat === null ? null : Number(req.body.lat)) : original.lat,
    lng: req.body.lng !== undefined ? (req.body.lng === null ? null : Number(req.body.lng)) : original.lng,
    updatedAt: new Date().toISOString(),
  };

  all[idx] = next;
  await writeGreenings(all);
  res.json(next);
});

app.delete("/api/greenings/:id", async (req, res) => {
  const { id } = req.params;
  const all = await readGreenings();
  const next = all.filter((item) => item.id !== id);

  if (next.length === all.length) {
    return res.status(404).json({ message: "record not found" });
  }

  await writeGreenings(next);
  res.status(204).send();
});

const WORKORDER_STATUS = ["待分配", "处理中", "待验收", "已完成", "已取消"];
const WORKORDER_TYPES = ["养护", "巡检"];

function buildWorkorderStats(items) {
  const byStatus = items.reduce((acc, item) => {
    const key = item.status || "unknown";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return {
    total: items.length,
    byStatus,
  };
}

app.get("/api/workorders", async (req, res) => {
  const { greeningId, status, keyword } = req.query;
  const all = await readWorkorders();

  const filtered = all.filter((item) => {
    const greeningOk = greeningId ? item.greeningId === greeningId : true;
    const statusOk = status ? item.status === status : true;
    const keywordOk = keyword
      ? [item.title, item.description, item.assignee, item.completionNotes]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(String(keyword).toLowerCase())
      : true;

    return greeningOk && statusOk && keywordOk;
  });

  res.json(filtered);
});

app.get("/api/workorders/stats", async (_, res) => {
  const all = await readWorkorders();
  res.json(buildWorkorderStats(all));
});

app.get("/api/workorders/:id", async (req, res) => {
  const { id } = req.params;
  const all = await readWorkorders();
  const item = all.find((wo) => wo.id === id);

  if (!item) {
    return res.status(404).json({ message: "workorder not found" });
  }

  res.json(item);
});

app.post("/api/workorders", async (req, res) => {
  const body = req.body || {};
  if (!body.greeningId || !body.title) {
    return res.status(400).json({ message: "greeningId and title are required" });
  }

  const all = await readWorkorders();
  const greenings = await readGreenings();
  const greening = greenings.find((g) => g.id === body.greeningId);

  const item = {
    id: Date.now().toString(),
    greeningId: body.greeningId,
    greeningName: greening?.name || "",
    greeningDistrict: greening?.district || "",
    type: WORKORDER_TYPES.includes(body.type) ? body.type : "养护",
    title: body.title,
    description: body.description || "",
    status: "待分配",
    assignee: body.assignee || "",
    materials: Array.isArray(body.materials) ? body.materials : [],
    planStartTime: body.planStartTime || "",
    actualStartTime: body.actualStartTime || "",
    actualEndTime: body.actualEndTime || "",
    durationHours: Number(body.durationHours) || 0,
    completionNotes: body.completionNotes || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  all.push(item);
  await writeWorkorders(all);
  res.status(201).json(item);
});

app.put("/api/workorders/:id", async (req, res) => {
  const { id } = req.params;
  const all = await readWorkorders();
  const idx = all.findIndex((item) => item.id === id);

  if (idx === -1) {
    return res.status(404).json({ message: "workorder not found" });
  }

  const original = all[idx];
  const body = req.body || {};

  if (body.status && !WORKORDER_STATUS.includes(body.status)) {
    return res.status(400).json({ message: "invalid status" });
  }

  const next = {
    ...original,
    ...body,
    durationHours: Number(body.durationHours ?? original.durationHours ?? 0),
    materials: Array.isArray(body.materials) ? body.materials : original.materials,
    updatedAt: new Date().toISOString(),
  };

  all[idx] = next;
  await writeWorkorders(all);
  res.json(next);
});

app.put("/api/workorders/:id/status", async (req, res) => {
  const { id } = req.params;
  const { status, notes, assignee } = req.body || {};

  if (!status || !WORKORDER_STATUS.includes(status)) {
    return res.status(400).json({ message: "valid status is required" });
  }

  const all = await readWorkorders();
  const idx = all.findIndex((item) => item.id === id);

  if (idx === -1) {
    return res.status(404).json({ message: "workorder not found" });
  }

  const original = all[idx];
  const updates = {
    status,
    updatedAt: new Date().toISOString(),
  };

  if (assignee) updates.assignee = assignee;
  if (notes) updates.completionNotes = (original.completionNotes || "") + (original.completionNotes ? "\n" : "") + notes;

  if (status === "处理中" && !original.actualStartTime) {
    updates.actualStartTime = new Date().toISOString();
  }
  if (status === "已完成" && !original.actualEndTime) {
    updates.actualEndTime = new Date().toISOString();
    if (original.actualStartTime) {
      const start = new Date(original.actualStartTime);
      const end = new Date(updates.actualEndTime);
      updates.durationHours = Number(((end - start) / (1000 * 60 * 60)).toFixed(2));
    }
  }

  const next = { ...original, ...updates };
  all[idx] = next;
  await writeWorkorders(all);
  res.json(next);
});

app.delete("/api/workorders/:id", async (req, res) => {
  const { id } = req.params;
  const all = await readWorkorders();
  const next = all.filter((item) => item.id !== id);

  if (next.length === all.length) {
    return res.status(404).json({ message: "workorder not found" });
  }

  await writeWorkorders(next);
  res.status(204).send();
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
