import {
  BrowserWindow,
  Menu,
  clipboard,
  dialog,
  shell,
} from 'electron';
import { accountPlatform, PLATFORM_LABEL } from '../src/types';
import { formatQuotaDiagnostics } from '../src/lib/quota';
import type { ConfigStore } from './store';
import type { ViewManager } from './viewManager';

export function showAccountContextMenu(
  mainWindow: BrowserWindow,
  store: ConfigStore,
  viewManager: ViewManager,
  accountId: string
): void {
  const account = store.getAccount(accountId);
  if (!account) return;
  const runtime = viewManager.getSnapshot().runtime[accountId];
  const split = store.getSplit();
  const isSleeping = !runtime || runtime.status === 'sleeping';
  const isSecondary = split.enabled && split.secondaryId === accountId;

  const setCooldown = (minutes: number | null, label?: string) => {
    void viewManager.setAccountCooldown(accountId, minutes, label);
  };

  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: isSecondary ? '关闭右侧分屏' : '在右侧分屏打开',
      enabled: store.getAccounts().length > 1,
      click: () => {
        if (isSecondary) {
          void viewManager.setSplitEnabled(false);
        } else {
          void viewManager.setSplitEnabled(true, accountId);
        }
      },
    },
    {
      label: '在独立窗口打开（副屏）',
      click: () => void viewManager.popOutAccount(accountId),
    },
    {
      label: '新建子标签页 (Ctrl+T)',
      click: () => void viewManager.createTab(accountId),
    },
    { type: 'separator' },
    {
      label: '刷新页面',
      click: () => viewManager.reload(accountId, false),
    },
    {
      label: '强制刷新（忽略缓存）',
      click: () => viewManager.reload(accountId, true),
    },
    {
      label: account.muted ? '取消静音' : '静音此账号',
      click: () => viewManager.toggleMute(accountId),
    },
    {
      label: account.pinned ? '取消防休眠置顶' : '置顶防休眠',
      click: () => void viewManager.updateAccount(accountId, { pinned: !account.pinned }),
    },
    {
      label: '立即刷新额度',
      click: () => void viewManager.refreshQuota(accountId, true),
    },
    {
      label: '复制额度诊断',
      click: () => {
        const rt = viewManager.getSnapshot().runtime[accountId];
        clipboard.writeText(formatQuotaDiagnostics({
          accountName: account.note?.trim() || account.name,
          platformLabel: PLATFORM_LABEL[accountPlatform(account)],
          label: rt?.quotaLabel ?? account.quotaLabel,
          diag: rt?.quotaDiag ?? account.quotaDiag ?? null,
          reason: account.quotaUnknownReason,
          checkedAt: rt?.quotaCheckedAt ?? account.quotaCheckedAt,
        }));
      },
    },
    {
      label: '修复此账号（清缓存分区）…',
      click: async () => {
        const res = await dialog.showMessageBox(mainWindow, {
          type: 'warning',
          buttons: ['取消', '确认修复'],
          defaultId: 0,
          cancelId: 0,
          title: '修复此账号',
          message: `确定要修复「${account.note?.trim() || account.name}」吗？`,
          detail: '将关闭此账号的页面与独立窗口，清除其独立分区的 Cookie、本地存储与全部缓存。'
            + '只会退出这一个账号，修复后需要重新登录；其他账号不受影响。',
        });
        if (res.response === 1) {
          await viewManager.clearAccountSession(accountId);
        }
      },
    },
    {
      label: '额度冷却倒计时',
      submenu: [
        { label: '30 分钟后提醒', click: () => setCooldown(30, '30 分钟冷却') },
        { label: '1 小时后提醒', click: () => setCooldown(60, '1 小时冷却') },
        { label: '3 小时后提醒', click: () => setCooldown(180, '3 小时冷却') },
        { label: '5 小时后提醒', click: () => setCooldown(300, '5 小时冷却') },
        { type: 'separator' },
        {
          label: '清除倒计时',
          enabled: Boolean(account.cooldownUntil),
          click: () => setCooldown(null),
        },
      ],
    },
    {
      label: isSleeping ? '唤醒账号' : '休眠释放内存',
      click: () => {
        if (isSleeping) {
          void viewManager.activateAccount(accountId);
        } else {
          viewManager.hibernateAccount(accountId);
        }
      },
    },
    { type: 'separator' },
    {
      label: accountPlatform(account) === 'custom'
        ? '自定义站点不支持形象同步'
        : isSleeping
          ? '刷新头像与名称（先唤醒账号）'
          : '刷新头像与名称（自定义不被覆盖）',
      enabled: !isSleeping && accountPlatform(account) !== 'custom',
      click: () => void viewManager.syncAccountProfile(accountId, true),
    },
    {
      label: '编辑账号设置…',
      click: () => {
        mainWindow.webContents.send('context:action', {
          action: 'edit',
          accountId,
        });
      },
    },
    {
      label: account.note ? '复制备注' : '复制账号名称与网址',
      click: () => {
        clipboard.writeText(
          account.note
            ? account.note
            : `${account.name} · ${account.url}`
        );
      },
    },
    {
      label: '打开开发者工具',
      enabled: !isSleeping,
      click: () => viewManager.openDevTools(accountId),
    },
    { type: 'separator' },
    {
      label: '删除账号…',
      click: async () => {
        const res = await dialog.showMessageBox(mainWindow, {
          type: 'warning',
          buttons: ['取消', '删除'],
          defaultId: 0,
          cancelId: 0,
          title: '删除账号',
          message: `确定要删除「${account.note?.trim() || account.name}」吗？`,
          detail: '此操作将从列表移除该账号、关闭其页面实例，并清除该账号的登录状态。',
        });
        if (res.response === 1) {
          viewManager.deleteAccount(accountId);
        }
      },
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  menu.popup({ window: mainWindow });
}

export function showWebContextMenu(
  ownerWindow: BrowserWindow,
  viewManager: ViewManager,
  accountId: string,
  wc: Electron.WebContents,
  params: Electron.ContextMenuParams,
  allowSplitAndSubtab: boolean
): void {
  const items: Electron.MenuItemConstructorOptions[] = [];

  if (params.isEditable) {
    items.push(
      { label: '撤销', role: 'undo', enabled: params.editFlags.canUndo },
      { label: '重做', role: 'redo', enabled: params.editFlags.canRedo },
      { type: 'separator' },
      { label: '剪切', role: 'cut', enabled: params.editFlags.canCut },
      { label: '复制', role: 'copy', enabled: params.editFlags.canCopy },
      { label: '粘贴', role: 'paste', enabled: params.editFlags.canPaste },
      { label: '全选', role: 'selectAll' }
    );
  } else if (params.selectionText) {
    items.push(
      { label: '复制选中文本', role: 'copy' },
      { type: 'separator' }
    );
  }

  if (params.linkURL) {
    if (allowSplitAndSubtab) {
      items.push({
        label: '在当前账号新标签页打开链接',
        click: () => void viewManager.createTab(accountId, params.linkURL),
      });
    }
    items.push(
      {
        label: '在系统默认浏览器中打开链接',
        click: () => {
          // Only web/mail/phone links leave the app; file: and custom
          // protocols from page content must not launch local handlers.
          if (/^(https?|mailto|tel):/i.test(params.linkURL)) {
            void shell.openExternal(params.linkURL);
          }
        },
      },
      {
        label: '复制链接地址',
        click: () => clipboard.writeText(params.linkURL),
      },
      { type: 'separator' }
    );
  }

  // Video/audio save (叠号 v0.9.8 save-media-to-downloads lesson):
  // generated clips in chat previously had no save entry at all —
  // only images did. Same session download path (cookies/proxy +
  // will-download bar) as image save.
  if ((params.mediaType === 'video' || params.mediaType === 'audio')
    && params.srcURL) {
    const kind = params.mediaType === 'video' ? '视频' : '音频';
    items.push(
      {
        label: `${kind}另存为…`,
        click: () => wc.downloadURL(params.srcURL),
      },
      {
        label: `复制${kind}地址`,
        click: () => clipboard.writeText(params.srcURL),
      },
      { type: 'separator' }
    );
  }

  if (params.mediaType === 'image' && params.srcURL) {
    items.push(
      {
        label: '复制图片',
        click: () => wc.copyImageAt(params.x, params.y),
      },
      {
        label: '图片另存为…',
        click: () => wc.downloadURL(params.srcURL),
      },
      {
        label: '复制图片地址',
        click: () => clipboard.writeText(params.srcURL),
      },
      { type: 'separator' }
    );
  }

  items.push(
    {
      label: '后退',
      enabled: wc.navigationHistory.canGoBack(),
      click: () => wc.navigationHistory.goBack(),
    },
    {
      label: '前进',
      enabled: wc.navigationHistory.canGoForward(),
      click: () => wc.navigationHistory.goForward(),
    },
    {
      label: '重新加载页面',
      click: () => wc.reload(),
    },
    { type: 'separator' },
    {
      label: '检查元素',
      click: () => wc.inspectElement(params.x, params.y),
    }
  );

  const menu = Menu.buildFromTemplate(items);
  menu.popup({ window: ownerWindow });
}

export function buildTrayMenu(
  mainWindow: BrowserWindow,
  store: ConfigStore,
  viewManager: ViewManager,
  onLockApp: () => void,
  onQuit: () => void,
  isLocked = false
): Menu {
  // Locked: no account names, no switching/settings from the tray —
  // only show the window (PIN prompt) or quit.
  if (isLocked) {
    return Menu.buildFromTemplate([
      {
        label: '显示 AI Pro 主窗口（已锁定）',
        click: () => {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        },
      },
      { type: 'separator' },
      { label: '退出 AI Pro', click: onQuit },
    ]);
  }
  const accounts = store.getAccounts();
  const activeId = store.getAll().activeAccountId;
  const hasPin = Boolean(store.getSettings().pinHash);

  const accountItems: Electron.MenuItemConstructorOptions[] = accounts.map((acct) => ({
    label: acct.note?.trim() || acct.name,
    type: 'radio',
    checked: acct.id === activeId,
    click: () => {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      void viewManager.activateAccount(acct.id);
    },
  }));

  return Menu.buildFromTemplate([
    {
      label: '显示 AI Pro 主窗口',
      click: () => {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      },
    },
    { type: 'separator' },
    ...(accountItems.length > 0
      ? accountItems
      : [{ label: '暂无账号', enabled: false }]),
    { type: 'separator' },
    {
      label: '添加朋友…',
      click: () => {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('context:action', { action: 'new-account' });
      },
    },
    {
      label: '休眠所有后台账号',
      enabled: accounts.length > 1,
      click: () => viewManager.hibernateInactive(),
    },
    ...(hasPin
      ? [
          {
            label: '立即锁定应用',
            click: onLockApp,
          },
        ]
      : []),
    {
      label: '设置…',
      click: () => {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('context:action', { action: 'open-settings' });
      },
    },
    {
      label: '检查更新…',
      click: () => {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
        mainWindow.webContents.send('context:action', { action: 'check-updates' });
      },
    },
    {
      label: '退出 AI Pro',
      click: onQuit,
    },
  ]);
}
