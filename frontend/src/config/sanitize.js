import DOMPurify from 'dompurify';

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.hasAttribute('target')) node.setAttribute('rel', 'noopener noreferrer');
});

export const sanitize = (html) => DOMPurify.sanitize(html ?? '', { ADD_ATTR: ['target'] });
