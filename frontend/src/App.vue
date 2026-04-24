<script setup>
import { computed, onMounted, reactive, ref, watch, h, Teleport } from "vue";
import { LMap, LTileLayer, LMarker, LPopup, LIcon, LTooltip } from "@vue-leaflet/vue-leaflet";
import L from "leaflet";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

const customIcon = (status) => {
  const colors = {
    "正常": "#28a745",
    "待养护": "#ffc107",
    "整改中": "#dc3545",
  };
  const color = colors[status] || "#6c757d";
  return L.divIcon({
    className: "custom-marker",
    html: `<div style="background:${color};width:24px;height:24px;border-radius:50%;border:2px solid #fff;box-shadow:0 2px 5px rgba(0,0,0,0.3);"></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
};

const activeTab = ref("greenings");
const tabs = [
  { id: "greenings", label: "绿化点位管理" },
  { id: "workorders", label: "工单管理" },
  { id: "map", label: "地图视图" },
];

const workorderStatuses = ["待分配", "处理中", "待验收", "已完成", "已取消"];
const workorderTypes = ["养护", "巡检"];
const districts = ["中心区", "滨河区", "开发区", "高新区"];
const statuses = ["正常", "待养护", "整改中"];
const types = ["街道绿地", "公园绿地", "附属绿地", "防护绿地"];

const emptyGreeningForm = () => ({
  name: "",
  district: "中心区",
  type: "街道绿地",
  area: 0,
  status: "正常",
  lastMaintenance: "",
  manager: "",
  lat: null,
  lng: null,
  notes: "",
});

const emptyWorkorderForm = () => ({
  greeningId: "",
  type: "养护",
  title: "",
  description: "",
  assignee: "",
  planStartTime: "",
  materials: [],
});

const emptyMaterial = () => ({ name: "", quantity: 0, unit: "" });

const greeningList = ref([]);
const workorderList = ref([]);
const loading = ref(false);
const editingGreeningId = ref("");
const editingWorkorderId = ref("");
const showWorkorderDetail = ref(false);
const selectedWorkorder = ref(null);
const mapMode = ref("view");

const greeningForm = reactive(emptyGreeningForm());
const workorderForm = reactive(emptyWorkorderForm());
const newMaterial = reactive(emptyMaterial());

const greeningFilters = reactive({
  district: "",
  status: "",
  keyword: "",
});

const workorderFilters = reactive({
  status: "",
  keyword: "",
});

const mapCenter = ref([31.82, 117.23]);
const mapZoom = ref(12);
const selectedMapMarker = ref(null);

const greeningStats = computed(() => {
  const totalArea = greeningList.value.reduce((sum, item) => sum + Number(item.area || 0), 0);
  return {
    total: greeningList.value.length,
    totalArea,
    normal: greeningList.value.filter((item) => item.status === "正常").length,
    pending: greeningList.value.filter((item) => item.status === "待养护").length,
    fixing: greeningList.value.filter((item) => item.status === "整改中").length,
  };
});

const workorderStats = computed(() => {
  const byStatus = {};
  workorderStatuses.forEach((s) => {
    byStatus[s] = workorderList.value.filter((w) => w.status === s).length;
  });
  return {
    total: workorderList.value.length,
    byStatus,
  };
});

const mapMarkers = computed(() => {
  return greeningList.value
    .filter((item) => item.lat !== null && item.lat !== undefined && item.lng !== null && item.lng !== undefined)
    .map((item) => ({
      ...item,
      latlng: [item.lat, item.lng],
      icon: customIcon(item.status),
    }));
});

function resetGreeningForm() {
  Object.assign(greeningForm, emptyGreeningForm());
  editingGreeningId.value = "";
}

function resetWorkorderForm() {
  Object.assign(workorderForm, emptyWorkorderForm());
  editingWorkorderId.value = "";
  newMaterial.name = "";
  newMaterial.quantity = 0;
  newMaterial.unit = "";
}

async function fetchGreenings() {
  loading.value = true;
  try {
    const query = new URLSearchParams();
    if (greeningFilters.district) query.set("district", greeningFilters.district);
    if (greeningFilters.status) query.set("status", greeningFilters.status);
    if (greeningFilters.keyword) query.set("keyword", greeningFilters.keyword);

    const res = await fetch(`/api/greenings?${query.toString()}`);
    greeningList.value = await res.json();
  } finally {
    loading.value = false;
  }
}

async function fetchWorkorders() {
  loading.value = true;
  try {
    const query = new URLSearchParams();
    if (workorderFilters.status) query.set("status", workorderFilters.status);
    if (workorderFilters.keyword) query.set("keyword", workorderFilters.keyword);

    const res = await fetch(`/api/workorders?${query.toString()}`);
    workorderList.value = await res.json();
  } finally {
    loading.value = false;
  }
}

async function submitGreeningForm() {
  const isEdit = Boolean(editingGreeningId.value);
  const method = isEdit ? "PUT" : "POST";
  const url = isEdit ? `/api/greenings/${editingGreeningId.value}` : "/api/greenings";

  await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(greeningForm),
  });

  resetGreeningForm();
  await fetchGreenings();
}

async function submitWorkorderForm() {
  const isEdit = Boolean(editingWorkorderId.value);
  const method = isEdit ? "PUT" : "POST";
  const url = isEdit ? `/api/workorders/${editingWorkorderId.value}` : "/api/workorders";

  await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(workorderForm),
  });

  resetWorkorderForm();
  await fetchWorkorders();
}

function startEditGreening(item) {
  editingGreeningId.value = item.id;
  Object.assign(greeningForm, item);
  activeTab.value = "greenings";
}

function startEditWorkorder(item) {
  editingWorkorderId.value = item.id;
  Object.assign(workorderForm, {
    greeningId: item.greeningId,
    type: item.type,
    title: item.title,
    description: item.description,
    assignee: item.assignee,
    planStartTime: item.planStartTime?.slice(0, 16) || "",
    materials: [...(item.materials || [])],
  });
  activeTab.value = "workorders";
}

function viewWorkorderDetail(item) {
  selectedWorkorder.value = { ...item };
  showWorkorderDetail.value = true;
}

async function removeGreening(id) {
  if (!confirm("确定要删除此绿化点位吗？")) return;
  await fetch(`/api/greenings/${id}`, { method: "DELETE" });
  await fetchGreenings();
}

async function removeWorkorder(id) {
  if (!confirm("确定要删除此工单吗？")) return;
  await fetch(`/api/workorders/${id}`, { method: "DELETE" });
  await fetchWorkorders();
}

async function updateWorkorderStatus(workorderId, newStatus, notes = "") {
  await fetch(`/api/workorders/${workorderId}/status`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: newStatus, notes }),
  });
  await fetchWorkorders();
  if (selectedWorkorder.value && selectedWorkorder.value.id === workorderId) {
    selectedWorkorder.value.status = newStatus;
  }
}

function addMaterial() {
  if (newMaterial.name && newMaterial.quantity > 0) {
    workorderForm.materials.push({
      name: newMaterial.name,
      quantity: Number(newMaterial.quantity),
      unit: newMaterial.unit || "",
    });
    newMaterial.name = "";
    newMaterial.quantity = 0;
    newMaterial.unit = "";
  }
}

function removeMaterial(index) {
  workorderForm.materials.splice(index, 1);
}

function createWorkorderFromGreening(greening) {
  workorderForm.greeningId = greening.id;
  workorderForm.title = `${greening.name} - 养护工单`;
  workorderForm.assignee = greening.manager || "";
  activeTab.value = "workorders";
}

function handleMapClick(event) {
  if (mapMode.value === "select") {
    const { lat, lng } = event.latlng;
    greeningForm.lat = Number(lat.toFixed(4));
    greeningForm.lng = Number(lng.toFixed(4));
    mapMode.value = "view";
  }
}

function selectOnMap() {
  if (!editingGreeningId.value && !greeningForm.name) {
    alert("请先填写点位名称");
    return;
  }
  mapMode.value = "select";
  activeTab.value = "map";
}

function formatDate(dateStr) {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  return d.toLocaleString("zh-CN");
}

function statusColor(status) {
  const colors = {
    "正常": "status-normal",
    "待养护": "status-pending",
    "整改中": "status-fixing",
    "待分配": "status-waiting",
    "处理中": "status-processing",
    "待验收": "status-checking",
    "已完成": "status-done",
    "已取消": "status-cancelled",
  };
  return colors[status] || "";
}

watch(activeTab, (newTab) => {
  if (newTab === "greenings") fetchGreenings();
  if (newTab === "workorders") fetchWorkorders();
  if (newTab === "map") fetchGreenings();
});

onMounted(() => {
  fetchGreenings();
  fetchWorkorders();
});
</script>

<template>
  <div class="container">
    <header class="header">
      <h1>城市绿化管理系统</h1>
      <p>Node.js + Vue + 本地文件存储（无数据库）</p>
    </header>

    <nav class="tabs">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        :class="['tab', { active: activeTab === tab.id }]"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </nav>

    <section v-if="activeTab === 'greenings'" class="tab-content">
      <section class="stats">
        <div class="card">点位总数：{{ greeningStats.total }}</div>
        <div class="card">绿化面积：{{ greeningStats.totalArea }} m²</div>
        <div class="card">正常状态：<span class="status-normal">{{ greeningStats.normal }}</span></div>
        <div class="card">待养护：<span class="status-pending">{{ greeningStats.pending }}</span></div>
        <div class="card">整改中：<span class="status-fixing">{{ greeningStats.fixing }}</span></div>
      </section>

      <section class="panel">
        <h2>{{ editingGreeningId ? '编辑绿化点位' : '新增绿化点位' }}</h2>
        <form class="form-grid" @submit.prevent="submitGreeningForm">
          <input v-model="greeningForm.name" placeholder="名称 *" required />
          <select v-model="greeningForm.district">
            <option v-for="item in districts" :key="item" :value="item">{{ item }}</option>
          </select>
          <select v-model="greeningForm.type">
            <option v-for="item in types" :key="item" :value="item">{{ item }}</option>
          </select>
          <input v-model.number="greeningForm.area" type="number" min="0" placeholder="面积(m²)" />
          <select v-model="greeningForm.status">
            <option v-for="item in statuses" :key="item" :value="item">{{ item }}</option>
          </select>
          <input v-model="greeningForm.lastMaintenance" type="date" />
          <input v-model="greeningForm.manager" placeholder="负责人/班组" />
          <div class="coords-row">
            <input v-model.number="greeningForm.lat" type="number" step="0.0001" placeholder="纬度" />
            <input v-model.number="greeningForm.lng" type="number" step="0.0001" placeholder="经度" />
            <button type="button" class="secondary" @click="selectOnMap">地图选点</button>
          </div>
          <input v-model="greeningForm.notes" placeholder="备注" />
          <div class="actions">
            <button type="submit">{{ editingGreeningId ? '保存修改' : '新增点位' }}</button>
            <button type="button" class="secondary" @click="resetGreeningForm">清空</button>
          </div>
        </form>
      </section>

      <section class="panel">
        <h2>筛选与列表</h2>
        <div class="filters">
          <select v-model="greeningFilters.district" @change="fetchGreenings">
            <option value="">全部片区</option>
            <option v-for="item in districts" :key="item" :value="item">{{ item }}</option>
          </select>
          <select v-model="greeningFilters.status" @change="fetchGreenings">
            <option value="">全部状态</option>
            <option v-for="item in statuses" :key="item" :value="item">{{ item }}</option>
          </select>
          <input v-model="greeningFilters.keyword" placeholder="关键字搜索" @keyup.enter="fetchGreenings" />
          <button @click="fetchGreenings">查询</button>
        </div>

        <div v-if="loading" class="loading">加载中...</div>
        <table v-else>
          <thead>
            <tr>
              <th>名称</th>
              <th>片区</th>
              <th>类型</th>
              <th>面积</th>
              <th>状态</th>
              <th>坐标</th>
              <th>养护日期</th>
              <th>负责人</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in greeningList" :key="item.id">
              <td>{{ item.name }}</td>
              <td>{{ item.district }}</td>
              <td>{{ item.type }}</td>
              <td>{{ item.area }}</td>
              <td><span :class="statusColor(item.status)">{{ item.status }}</span></td>
              <td>
                <template v-if="item.lat !== null && item.lat !== undefined && item.lng !== null && item.lng !== undefined">
                  {{ item.lat }}, {{ item.lng }}
                </template>
                <template v-else>-</template>
              </td>
              <td>{{ item.lastMaintenance || '-' }}</td>
              <td>{{ item.manager || '-' }}</td>
              <td class="row-actions">
                <button class="small" @click="startEditGreening(item)">编辑</button>
                <button class="small" @click="createWorkorderFromGreening(item)">开工单</button>
                <button class="small danger" @click="removeGreening(item.id)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </section>

    <section v-if="activeTab === 'workorders'" class="tab-content">
      <section class="stats">
        <div class="card">工单总数：{{ workorderStats.total }}</div>
        <div class="card" v-for="(count, status) in workorderStats.byStatus" :key="status">
          {{ status }}：<span :class="statusColor(status)">{{ count }}</span>
        </div>
      </section>

      <section class="panel">
        <h2>{{ editingWorkorderId ? '编辑工单' : '新建工单' }}</h2>
        <form class="form-grid" @submit.prevent="submitWorkorderForm">
          <select v-model="workorderForm.greeningId" required>
            <option value="">选择关联点位 *</option>
            <option v-for="g in greeningList" :key="g.id" :value="g.id">
              {{ g.name }} ({{ g.district }})
            </option>
          </select>
          <select v-model="workorderForm.type">
            <option v-for="t in workorderTypes" :key="t" :value="t">{{ t }}</option>
          </select>
          <input v-model="workorderForm.title" placeholder="工单标题 *" required />
          <input v-model="workorderForm.assignee" placeholder="负责人/班组" />
          <input v-model="workorderForm.planStartTime" type="datetime-local" />
          <textarea v-model="workorderForm.description" placeholder="描述" rows="2"></textarea>

          <div class="materials-section" v-if="workorderForm.materials.length > 0 || editingWorkorderId">
            <h4>材料清单</h4>
            <table class="small-table">
              <thead>
                <tr>
                  <th>材料名称</th>
                  <th>数量</th>
                  <th>单位</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(m, idx) in workorderForm.materials" :key="idx">
                  <td>{{ m.name }}</td>
                  <td>{{ m.quantity }}</td>
                  <td>{{ m.unit || '-' }}</td>
                  <td>
                    <button type="button" class="small danger" @click="removeMaterial(idx)">移除</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="add-material">
            <input v-model="newMaterial.name" placeholder="材料名称" />
            <input v-model.number="newMaterial.quantity" type="number" min="0" placeholder="数量" />
            <input v-model="newMaterial.unit" placeholder="单位(如: kg, L)" />
            <button type="button" @click="addMaterial">添加材料</button>
          </div>

          <div class="actions">
            <button type="submit">{{ editingWorkorderId ? '保存修改' : '创建工单' }}</button>
            <button type="button" class="secondary" @click="resetWorkorderForm">清空</button>
          </div>
        </form>
      </section>

      <section class="panel">
        <h2>工单列表</h2>
        <div class="filters">
          <select v-model="workorderFilters.status" @change="fetchWorkorders">
            <option value="">全部状态</option>
            <option v-for="s in workorderStatuses" :key="s" :value="s">{{ s }}</option>
          </select>
          <input v-model="workorderFilters.keyword" placeholder="关键字搜索" @keyup.enter="fetchWorkorders" />
          <button @click="fetchWorkorders">查询</button>
        </div>

        <div v-if="loading" class="loading">加载中...</div>
        <table v-else>
          <thead>
            <tr>
              <th>工单标题</th>
              <th>关联点位</th>
              <th>类型</th>
              <th>状态</th>
              <th>负责人</th>
              <th>用时</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in workorderList" :key="item.id">
              <td>{{ item.title }}</td>
              <td>{{ item.greeningName }}</td>
              <td>{{ item.type }}</td>
              <td><span :class="statusColor(item.status)">{{ item.status }}</span></td>
              <td>{{ item.assignee || '-' }}</td>
              <td>{{ item.durationHours > 0 ? item.durationHours + 'h' : '-' }}</td>
              <td>{{ formatDate(item.createdAt) }}</td>
              <td class="row-actions">
                <button class="small" @click="viewWorkorderDetail(item)">详情</button>
                <button class="small" @click="startEditWorkorder(item)">编辑</button>
                <button class="small danger" @click="removeWorkorder(item.id)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </section>

    <section v-if="activeTab === 'map'" class="tab-content">
      <section class="panel">
        <div class="map-header">
          <h2>地图视图</h2>
          <div v-if="mapMode === 'select'" class="map-hint">
            👆 点击地图选择点位坐标
            <button class="secondary small" @click="mapMode = 'view'">取消选点</button>
          </div>
        </div>

        <div class="map-legend">
          <span class="legend-item"><span class="dot normal"></span> 正常</span>
          <span class="legend-item"><span class="dot pending"></span> 待养护</span>
          <span class="legend-item"><span class="dot fixing"></span> 整改中</span>
        </div>

        <div class="map-container">
          <LMap
            :zoom="mapZoom"
            :center="mapCenter"
            :use-global-leaflet="true"
            @click="handleMapClick"
            :class="{ 'map-select-mode': mapMode === 'select' }"
          >
            <LTileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />

            <LMarker
              v-for="marker in mapMarkers"
              :key="marker.id"
              :lat-lng="marker.latlng"
              :icon="marker.icon"
              @click="selectedMapMarker = marker"
            >
              <LTooltip>
                <strong>{{ marker.name }}</strong><br />
                状态: {{ marker.status }}<br />
                片区: {{ marker.district }}
              </LTooltip>
              <LPopup>
                <div class="popup-content">
                  <h4>{{ marker.name }}</h4>
                  <p>类型: {{ marker.type }}</p>
                  <p>状态: <span :class="statusColor(marker.status)">{{ marker.status }}</span></p>
                  <p>面积: {{ marker.area }} m²</p>
                  <p>负责人: {{ marker.manager || '-' }}</p>
                  <p>坐标: {{ marker.lat }}, {{ marker.lng }}</p>
                  <div class="popup-actions">
                    <button class="small" @click="startEditGreening(marker)">编辑</button>
                    <button class="small" @click="createWorkorderFromGreening(marker)">开工单</button>
                  </div>
                </div>
              </LPopup>
            </LMarker>
          </LMap>
        </div>

        <div v-if="selectedMapMarker" class="map-info-panel">
          <h3>{{ selectedMapMarker.name }}</h3>
          <div class="info-grid">
            <div><strong>片区:</strong> {{ selectedMapMarker.district }}</div>
            <div><strong>类型:</strong> {{ selectedMapMarker.type }}</div>
            <div><strong>状态:</strong> <span :class="statusColor(selectedMapMarker.status)">{{ selectedMapMarker.status }}</span></div>
            <div><strong>面积:</strong> {{ selectedMapMarker.area }} m²</div>
            <div><strong>负责人:</strong> {{ selectedMapMarker.manager || '-' }}</div>
            <div><strong>坐标:</strong> {{ selectedMapMarker.lat }}, {{ selectedMapMarker.lng }}</div>
          </div>
          <div class="info-actions">
            <button @click="startEditGreening(selectedMapMarker)">编辑点位</button>
            <button @click="createWorkorderFromGreening(selectedMapMarker)">创建工单</button>
          </div>
        </div>
      </section>
    </section>

    <Teleport to="body">
      <div v-if="showWorkorderDetail" class="modal-overlay" @click.self="showWorkorderDetail = false">
        <div class="modal">
          <div class="modal-header">
            <h3>工单详情</h3>
            <button class="secondary small" @click="showWorkorderDetail = false">关闭</button>
          </div>
          <div v-if="selectedWorkorder" class="modal-body">
            <div class="detail-grid">
              <div><strong>工单标题:</strong> {{ selectedWorkorder.title }}</div>
              <div><strong>类型:</strong> {{ selectedWorkorder.type }}</div>
              <div><strong>状态:</strong> <span :class="statusColor(selectedWorkorder.status)">{{ selectedWorkorder.status }}</span></div>
              <div><strong>负责人:</strong> {{ selectedWorkorder.assignee || '-' }}</div>
              <div><strong>关联点位:</strong> {{ selectedWorkorder.greeningName }}</div>
              <div><strong>片区:</strong> {{ selectedWorkorder.greeningDistrict }}</div>
              <div><strong>计划开始:</strong> {{ formatDate(selectedWorkorder.planStartTime) }}</div>
              <div><strong>实际开始:</strong> {{ formatDate(selectedWorkorder.actualStartTime) }}</div>
              <div><strong>实际结束:</strong> {{ formatDate(selectedWorkorder.actualEndTime) }}</div>
              <div><strong>用时:</strong> {{ selectedWorkorder.durationHours > 0 ? selectedWorkorder.durationHours + ' 小时' : '-' }}</div>
            </div>

            <div v-if="selectedWorkorder.description" class="detail-section">
              <h4>描述</h4>
              <p>{{ selectedWorkorder.description }}</p>
            </div>

            <div v-if="selectedWorkorder.materials && selectedWorkorder.materials.length > 0" class="detail-section">
              <h4>材料清单</h4>
              <table class="small-table">
                <thead>
                  <tr><th>材料名称</th><th>数量</th><th>单位</th></tr>
                </thead>
                <tbody>
                  <tr v-for="(m, idx) in selectedWorkorder.materials" :key="idx">
                    <td>{{ m.name }}</td>
                    <td>{{ m.quantity }}</td>
                    <td>{{ m.unit || '-' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="selectedWorkorder.completionNotes" class="detail-section">
              <h4>完成记录</h4>
              <pre>{{ selectedWorkorder.completionNotes }}</pre>
            </div>

            <div class="detail-section">
              <h4>状态流转</h4>
              <div class="status-flow">
                <button
                  v-for="s in workorderStatuses"
                  :key="s"
                  :class="['small', { active: s === selectedWorkorder.status, secondary: s !== selectedWorkorder.status }]"
                  @click="updateWorkorderStatus(selectedWorkorder.id, s)"
                >
                  {{ s }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
