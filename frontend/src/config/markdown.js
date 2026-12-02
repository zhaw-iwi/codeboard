import MarkdownIt from 'markdown-it';

const md = new MarkdownIt({ html: false, linkify: false, breaks: true }).disable(['image', 'link', 'autolink']);

export const markdownToHtml = (text) => md.render(text ?? '');
