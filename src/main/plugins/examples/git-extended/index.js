/**
 * Git Extended 插件
 * 提供 Git 命令增强功能
 */

const { execSync } = require('child_process');

/**
 * 插件激活
 */
async function activate(context) {
  const { commands, completion, logger } = context;

  logger.info('Git Extended 插件已激活');

  // 注册快速提交命令
  commands.register('quickCommit', async (message) => {
    try {
      if (!message) {
        message = 'Quick commit';
      }
      execSync(`git add -A && git commit -m "${message}"`, { encoding: 'utf-8' });
      logger.info(`快速提交成功: ${message}`);
      return { success: true, message };
    } catch (error) {
      logger.error('快速提交失败:', error);
      throw error;
    }
  });

  // 注册切换分支命令
  commands.register('switchBranch', async (branch) => {
    try {
      if (!branch) {
        // 获取分支列表
        const branches = execSync('git branch --format="%(refname:short)"', { encoding: 'utf-8' })
          .trim()
          .split('\n');
        return { branches };
      }
      execSync(`git checkout ${branch}`, { encoding: 'utf-8' });
      logger.info(`切换到分支: ${branch}`);
      return { success: true, branch };
    } catch (error) {
      logger.error('切换分支失败:', error);
      throw error;
    }
  });

  // 注册创建分支命令
  commands.register('createBranch', async (branchName) => {
    try {
      if (!branchName) {
        throw new Error('分支名称不能为空');
      }
      execSync(`git checkout -b ${branchName}`, { encoding: 'utf-8' });
      logger.info(`创建并切换到新分支: ${branchName}`);
      return { success: true, branch: branchName };
    } catch (error) {
      logger.error('创建分支失败:', error);
      throw error;
    }
  });

  // 注册 Git 补全提供者
  completion.registerProvider({
    name: 'git-extended',
    supports: (input) => {
      return input.startsWith('git ');
    },
    provide: async (input, cwd) => {
      const items = [];

      // Git 子命令补全
      if (input.match(/^git\s+\w*$/)) {
        const subcommands = [
          { label: 'add', detail: '添加文件到暂存区' },
          { label: 'branch', detail: '分支管理' },
          { label: 'checkout', detail: '切换分支或恢复文件' },
          { label: 'clone', detail: '克隆仓库' },
          { label: 'commit', detail: '提交更改' },
          { label: 'diff', detail: '查看差异' },
          { label: 'fetch', detail: '获取远程更新' },
          { label: 'init', detail: '初始化仓库' },
          { label: 'log', detail: '查看提交日志' },
          { label: 'merge', detail: '合并分支' },
          { label: 'pull', detail: '拉取远程更新' },
          { label: 'push', detail: '推送到远程' },
          { label: 'rebase', detail: '变基' },
          { label: 'reset', detail: '重置' },
          { label: 'stash', detail: '暂存更改' },
          { label: 'status', detail: '查看状态' },
          { label: 'switch', detail: '切换分支' },
          { label: 'tag', detail: '标签管理' },
        ];

        const query = input.replace(/^git\s+/, '');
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

      // Git 分支补全
      if (input.match(/^git\s+(checkout|switch|merge|rebase|push|pull)\s+\w*$/)) {
        try {
          const branches = execSync('git branch --format="%(refname:short)"', {
            encoding: 'utf-8',
            cwd,
          })
            .trim()
            .split('\n')
            .filter(Boolean);

          const query = input.split(/\s+/).pop() || '';
          for (const branch of branches) {
            if (branch.startsWith(query)) {
              items.push({
                label: branch,
                kind: 'branch',
                detail: '分支',
                insertText: branch,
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
