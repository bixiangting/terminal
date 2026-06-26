/**
 * Docker Tools 插件
 * 提供 Docker 命令补全和管理工具
 */

const { execSync } = require('child_process');

/**
 * 插件激活
 */
async function activate(context) {
  const { commands, completion, logger } = context;

  logger.info('Docker Tools 插件已激活');

  // 注册查看运行容器命令
  commands.register('ps', async () => {
    try {
      const output = execSync('docker ps --format="table {{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}"', {
        encoding: 'utf-8',
      });
      logger.info('运行中的容器:\n' + output);
      return { success: true, output };
    } catch (error) {
      logger.error('获取容器列表失败:', error);
      throw error;
    }
  });

  // 注册查看镜像命令
  commands.register('images', async () => {
    try {
      const output = execSync('docker images --format="table {{.Repository}}\t{{.Tag}}\t{{.Size}}"', {
        encoding: 'utf-8',
      });
      logger.info('镜像列表:\n' + output);
      return { success: true, output };
    } catch (error) {
      logger.error('获取镜像列表失败:', error);
      throw error;
    }
  });

  // 注册清理命令
  commands.register('clean', async () => {
    try {
      logger.info('开始清理未使用的 Docker 资源...');

      // 清理停止的容器
      execSync('docker container prune -f', { encoding: 'utf-8' });

      // 清理未使用的镜像
      execSync('docker image prune -f', { encoding: 'utf-8' });

      // 清理未使用的网络
      execSync('docker network prune -f', { encoding: 'utf-8' });

      // 清理未使用的卷
      execSync('docker volume prune -f', { encoding: 'utf-8' });

      logger.info('Docker 资源清理完成');
      return { success: true };
    } catch (error) {
      logger.error('清理 Docker 资源失败:', error);
      throw error;
    }
  });

  // 注册 Docker 补全提供者
  completion.registerProvider({
    name: 'docker-commands',
    supports: (input) => {
      return input.startsWith('docker ') || input.startsWith('docker-compose ');
    },
    provide: async (input, cwd) => {
      const items = [];

      // Docker 子命令补全
      if (input.match(/^docker\s+\w*$/)) {
        const subcommands = [
          { label: 'build', detail: '构建镜像' },
          { label: 'commit', detail: '创建镜像' },
          { label: 'cp', detail: '复制文件' },
          { label: 'create', detail: '创建容器' },
          { label: 'exec', detail: '在运行的容器中执行命令' },
          { label: 'images', detail: '列出镜像' },
          { label: 'inspect', detail: '查看详细信息' },
          { label: 'kill', detail: '杀死容器' },
          { label: 'logs', detail: '查看容器日志' },
          { label: 'network', detail: '网络管理' },
          { label: 'pause', detail: '暂停容器' },
          { label: 'port', detail: '查看端口映射' },
          { label: 'ps', detail: '列出容器' },
          { label: 'pull', detail: '拉取镜像' },
          { label: 'push', detail: '推送镜像' },
          { label: 'restart', detail: '重启容器' },
          { label: 'rm', detail: '删除容器' },
          { label: 'rmi', detail: '删除镜像' },
          { label: 'run', detail: '运行容器' },
          { label: 'save', detail: '保存镜像' },
          { label: 'start', detail: '启动容器' },
          { label: 'stop', detail: '停止容器' },
          { label: 'tag', detail: '标记镜像' },
          { label: 'volume', detail: '卷管理' },
        ];

        const query = input.replace(/^docker\s+/, '');
        for (const cmd of subcommands) {
          if (cmd.label.startsWith(query)) {
            items.push({
              label: cmd.label,
              kind: 'subcommand',
              detail: cmd.detail,
              insertText: cmd.label,
            });
          }
        }
      }

      // Docker 容器补全
      if (input.match(/^docker\s+(exec|logs|inspect|kill|pause|restart|rm|start|stop|unpause)\s+\w*$/)) {
        try {
          const containers = execSync('docker ps -a --format="{{.Names}}"', {
            encoding: 'utf-8',
            cwd,
          })
            .trim()
            .split('\n')
            .filter(Boolean);

          const query = input.split(/\s+/).pop() || '';
          for (const container of containers) {
            if (container.startsWith(query)) {
              items.push({
                label: container,
                kind: 'container',
                detail: '容器',
                insertText: container,
              });
            }
          }
        } catch {
          // 忽略错误
        }
      }

      // Docker 镜像补全
      if (input.match(/^docker\s+(run|rmi|save|tag|inspect)\s+\w*$/)) {
        try {
          const images = execSync('docker images --format="{{.Repository}}:{{.Tag}}"', {
            encoding: 'utf-8',
            cwd,
          })
            .trim()
            .split('\n')
            .filter(Boolean);

          const query = input.split(/\s+/).pop() || '';
          for (const image of images) {
            if (image.startsWith(query)) {
              items.push({
                label: image,
                kind: 'image',
                detail: '镜像',
                insertText: image,
              });
            }
          }
        } catch {
          // 忽略错误
        }
      }

      // Docker Compose 服务补全
      if (input.match(/^docker-compose\s+(up|down|restart|logs|exec|build)\s+\w*$/)) {
        try {
          const output = execSync('docker-compose config --services', {
            encoding: 'utf-8',
            cwd,
          });
          const services = output.trim().split('\n').filter(Boolean);

          const query = input.split(/\s+/).pop() || '';
          for (const service of services) {
            if (service.startsWith(query)) {
              items.push({
                label: service,
                kind: 'service',
                detail: '服务',
                insertText: service,
              });
            }
          }
        } catch {
          // 忽略错误
        }
      }

      return items;
    },
  });
}

/**
 * 插件停用
 */
async function deactivate() {
  // 清理资源
}

module.exports = {
  activate,
  deactivate,
};
