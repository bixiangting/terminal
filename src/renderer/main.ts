/**
 * 渲染进程入口
 */

import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './styles/global.css';

// 创建 Vue 应用
const app = createApp(App);

// 注册 Pinia 状态管理
app.use(createPinia());

// 挂载应用
app.mount('#app');
