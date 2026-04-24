<script setup>
import { computed, onMounted, reactive, ref } from "vue";

const emptyForm = () => ({
  name: "",
  district: "中心区",
  type: "街道绿地",
  area: 0,
  status: "正常",
  lastMaintenance: "",
  manager: "",
  notes: "",
});

const list = ref([]);
const loading = ref(false);
const editingId = ref("");
const form = reactive(emptyForm());
const filters = reactive({
  district: "",
  status: "",
  keyword: "",
});

const districts = ["中心区", "滨河区", "开发区", "高新区"];
const statuses = ["正常", "待养护", "整改中"];
const types = ["街道绿地", "公园绿地", "附属绿地", "防护绿地"];

const stats = computed(() => {
  const totalArea = list.value.reduce((sum, item) => sum + Number(item.area || 0), 0);
  return {
    total: list.value.length,
    totalArea,
    normal: list.value.filter((item) => item.status === "正常").length,
  };
});

function resetForm() {
  Object.assign(form, emptyForm());
  editingId.value = "";
}

async function fetchList() {
  loading.value = true;
  try {
    const query = new URLSearchParams();
    if (filters.district) query.set("district", filters.district);
    if (filters.status) query.set("status", filters.status);
    if (filters.keyword) query.set("keyword", filters.keyword);

    const res = await fetch(`/api/greenings?${query.toString()}`);
    list.value = await res.json();
  } finally {
    loading.value = false;
  }
}

async function submitForm() {
  const isEdit = Boolean(editingId.value);
  const method = isEdit ? "PUT" : "POST";
  const url = isEdit ? `/api/greenings/${editingId.value}` : "/api/greenings";

  await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(form),
  });

  resetForm();
  await fetchList();
}

function startEdit(item) {
  editingId.value = item.id;
  Object.assign(form, item);
}

async function removeItem(id) {
  await fetch(`/api/greenings/${id}`, { method: "DELETE" });
  await fetchList();
}

onMounted(fetchList);
</script>

<template>
  <div class="container">
    <header class="header">
      <h1>城市绿化管理系统</h1>
      <p>Node.js + Vue + 本地文件存储（无数据库）</p>
    </header>

    <section class="stats">
      <div class="card">点位总数：{{ stats.total }}</div>
      <div class="card">绿化面积：{{ stats.totalArea }} m²</div>
      <div class="card">正常状态：{{ stats.normal }}</div>
    </section>

    <section class="panel">
      <h2>{{ editingId ? "编辑绿化点位" : "新增绿化点位" }}</h2>
      <form class="form-grid" @submit.prevent="submitForm">
        <input v-model="form.name" placeholder="名称" required />
        <select v-model="form.district">
          <option v-for="item in districts" :key="item" :value="item">{{ item }}</option>
        </select>
        <select v-model="form.type">
          <option v-for="item in types" :key="item" :value="item">{{ item }}</option>
        </select>
        <input v-model.number="form.area" type="number" min="0" placeholder="面积(m²)" />
        <select v-model="form.status">
          <option v-for="item in statuses" :key="item" :value="item">{{ item }}</option>
        </select>
        <input v-model="form.lastMaintenance" type="date" />
        <input v-model="form.manager" placeholder="负责人/班组" />
        <input v-model="form.notes" placeholder="备注" />
        <div class="actions">
          <button type="submit">{{ editingId ? "保存修改" : "新增点位" }}</button>
          <button type="button" class="secondary" @click="resetForm">清空</button>
        </div>
      </form>
    </section>

    <section class="panel">
      <h2>筛选与列表</h2>
      <div class="filters">
        <select v-model="filters.district" @change="fetchList">
          <option value="">全部片区</option>
          <option v-for="item in districts" :key="item" :value="item">{{ item }}</option>
        </select>
        <select v-model="filters.status" @change="fetchList">
          <option value="">全部状态</option>
          <option v-for="item in statuses" :key="item" :value="item">{{ item }}</option>
        </select>
        <input v-model="filters.keyword" placeholder="关键字搜索" @keyup.enter="fetchList" />
        <button @click="fetchList">查询</button>
      </div>

      <div v-if="loading">加载中...</div>
      <table v-else>
        <thead>
          <tr>
            <th>名称</th>
            <th>片区</th>
            <th>类型</th>
            <th>面积</th>
            <th>状态</th>
            <th>养护日期</th>
            <th>负责人</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in list" :key="item.id">
            <td>{{ item.name }}</td>
            <td>{{ item.district }}</td>
            <td>{{ item.type }}</td>
            <td>{{ item.area }}</td>
            <td>{{ item.status }}</td>
            <td>{{ item.lastMaintenance }}</td>
            <td>{{ item.manager }}</td>
            <td class="row-actions">
              <button class="small" @click="startEdit(item)">编辑</button>
              <button class="small danger" @click="removeItem(item.id)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
