/**
 * 纸页外壳：标题、正文、动作条统一结构。
 * 所有内容都放进 .sheet__body，紧凑模式只需要处理这一层滚动；
 * 便条 / 特写这类没有正文的纸页仍可单独写。
 */
export function sheetShell({ title = '', body = '', acts = '', className = '', dataSingle = false } = {}) {
  return `
    <div class="sheet${className ? ` ${className}` : ''}"${dataSingle ? ' data-single="true"' : ''}>
      <button class="sheet__close" aria-label="关闭">×</button>
      ${title ? `<h2 class="sheet__title">${title}</h2>` : ''}
      <div class="sheet__rule"></div>
      <div class="sheet__body">${body}</div>
      ${acts ? `<div class="sheet__acts">${acts}</div>` : ''}
    </div>`;
}
