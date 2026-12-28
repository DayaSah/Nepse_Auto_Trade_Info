/*
 * Small self-contained Markdown renderer for the NEPSE journal viewer.
 * No external dependencies. Raw HTML is escaped; only generated tags survive.
 * Supports headings, paragraphs, emphasis, inline/fenced code, links,
 * blockquotes, ordered/unordered lists, horizontal rules and GFM tables.
 */
(function (global) {
  "use strict";

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function unescapeBasicEntities(value) {
    return String(value)
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  }

  function safeUrl(encoded) {
    var raw = unescapeBasicEntities(encoded).trim();
    if (!raw || /[\u0000-\u001f\u007f]/.test(raw)) return null;
    if (/^(https?:\/\/|mailto:)/i.test(raw)) return escapeHtml(raw);
    if (/^(#|\/(?!\/)|\.{1,2}\/)/.test(raw)) return escapeHtml(raw);
    // Plain relative path such as OHLCV/README.md (no scheme/colon/backslash).
    if (/^[A-Za-z0-9_][A-Za-z0-9_\-./]*$/.test(raw)) return escapeHtml(raw);
    return null;
  }

  function renderInline(input) {
    var s = escapeHtml(input);
    var codeTokens = [];

    // Inline code first, so emphasis/link syntax inside code is literal.
    s = s.replace(/`([^`\n]+)`/g, function (_m, code) {
      var token = "\u0000C" + codeTokens.length + "\u0000";
      codeTokens.push(code);
      return token;
    });

    // Images.
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, alt, url) {
      var safe = safeUrl(url);
      if (!safe) return m;
      return '<img src="' + safe + '" alt="' + alt + '" loading="lazy">';
    });

    // Links.
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, label, url) {
      var safe = safeUrl(url);
      if (!safe) return m;
      var external = /^https?:\/\//i.test(unescapeBasicEntities(url));
      return (
        '<a href="' + safe + '"' +
        (external ? ' target="_blank" rel="noopener noreferrer"' : "") +
        ">" + label + "</a>"
      );
    });

    // Strong, strikethrough, emphasis.
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/__([^_\n]+?)__/g, "<strong>$1</strong>");
    s = s.replace(/~~([^~\n]+?)~~/g, "<del>$1</del>");
    s = s.replace(/(^|[\s(])\*([^*\n]+?)\*(?=$|[\s).,;:!?])/g, "$1<em>$2</em>");
    s = s.replace(/(^|[\s(])_([^_\n]+?)_(?=$|[\s).,;:!?])/g, "$1<em>$2</em>");

    s = s.replace(/\u0000C(\d+)\u0000/g, function (_m, idx) {
      return "<code>" + codeTokens[Number(idx)] + "</code>";
    });
    return s;
  }

  function matchListItem(line) {
    var m = line.match(/^(\s*)([-*+])\s+(.*)$/);
    if (m) {
      return { indent: m[1].length, ordered: false, start: 1, text: m[3] };
    }
    var o = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (o) {
      return { indent: o[1].length, ordered: true, start: Number(o[2]), text: o[3] };
    }
    return null;
  }

  function renderList(nodes) {
    var html = "";
    var i = 0;
    while (i < nodes.length) {
      var ordered = nodes[i].ordered;
      var group = [];
      while (i < nodes.length && nodes[i].ordered === ordered) {
        group.push(nodes[i]);
        i += 1;
      }
      if (ordered) {
        var start = group[0].start;
        html += "<ol" + (start && start !== 1 ? ' start="' + start + '"' : "") + ">";
      } else {
        html += "<ul>";
      }
      for (var g = 0; g < group.length; g += 1) {
        var node = group[g];
        html += "<li>" + renderInline(node.text);
        if (node.children && node.children.length) {
          html += renderList(node.children);
        }
        html += "</li>";
      }
      html += ordered ? "</ol>" : "</ul>";
    }
    return html;
  }

  function parseList(lines, start) {
    var roots = [];
    var stack = [];
    var rootIndent = null;
    var rootOrdered = null;
    var i = start;
    var lastNode = null;

    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) {
        var j = i + 1;
        while (j < lines.length && !lines[j].trim()) j += 1;
        if (j < lines.length) {
          var nextItem = matchListItem(lines[j]);
          if (nextItem && nextItem.indent >= rootIndent) {
            i = j;
            continue;
          }
        }
        break;
      }

      var item = matchListItem(line);
      if (!item) {
        // Lazy continuation of the previous list item, if indented enough.
        var indent = (line.match(/^\s*/) || [""])[0].length;
        if (lastNode && indent > lastNode.indent && !/^(#|>|```|~~~)/.test(line.trim())) {
          lastNode.text += " " + line.trim();
          i += 1;
          continue;
        }
        break;
      }

      if (rootIndent === null) {
        rootIndent = item.indent;
        rootOrdered = item.ordered;
      }
      if (item.indent < rootIndent) break;
      if (item.indent === rootIndent && item.ordered !== rootOrdered) break;

      var node = {
        indent: item.indent,
        ordered: item.ordered,
        start: item.start,
        text: item.text,
        children: []
      };

      while (stack.length && stack[stack.length - 1].indent > node.indent) {
        stack.pop();
      }
      if (stack.length && stack[stack.length - 1].indent === node.indent) {
        stack.pop();
      }
      if (stack.length && stack[stack.length - 1].indent < node.indent) {
        stack[stack.length - 1].children.push(node);
      } else {
        roots.push(node);
      }
      stack.push(node);
      lastNode = node;
      i += 1;
    }

    return { html: renderList(roots), next: i };
  }

  function splitTableRow(line) {
    var s = line.trim();
    if (s.charAt(0) === "|") s = s.slice(1);
    if (s.charAt(s.length - 1) === "|") s = s.slice(0, -1);
    var cells = [];
    var cur = "";
    for (var i = 0; i < s.length; i += 1) {
      if (s.charAt(i) === "\\" && s.charAt(i + 1) === "|") {
        cur += "|";
        i += 1;
      } else if (s.charAt(i) === "|") {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += s.charAt(i);
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function isTableDelimiter(line) {
    if (!line || line.indexOf("-") === -1) return false;
    var cells = splitTableRow(line);
    if (!cells.length) return false;
    for (var i = 0; i < cells.length; i += 1) {
      if (!/^:?-{3,}:?$/.test(cells[i])) return false;
    }
    return line.indexOf("|") !== -1 || cells.length === 1;
  }

  function renderTable(headerLine, delimiterLine, rows) {
    var headers = splitTableRow(headerLine);
    var delimiters = splitTableRow(delimiterLine);
    if (!headers.length || headers.length !== delimiters.length) return null;

    var aligns = delimiters.map(function (cell) {
      var left = cell.charAt(0) === ":";
      var right = cell.charAt(cell.length - 1) === ":";
      if (left && right) return "center";
      if (right) return "right";
      if (left) return "left";
      return "";
    });
    var alignAttr = function (idx) {
      return aligns[idx] ? ' class="align-' + aligns[idx] + '"' : "";
    };

    var html = '<div class="table-wrap"><table><thead><tr>';
    for (var h = 0; h < headers.length; h += 1) {
      html += "<th" + alignAttr(h) + ">" + renderInline(headers[h]) + "</th>";
    }
    html += "</tr></thead><tbody>";
    for (var r = 0; r < rows.length; r += 1) {
      var cells = splitTableRow(rows[r]);
      html += "<tr>";
      for (var c = 0; c < headers.length; c += 1) {
        html += "<td" + alignAttr(c) + ">" + renderInline(cells[c] || "") + "</td>";
      }
      html += "</tr>";
    }
    html += "</tbody></table></div>";
    return html;
  }

  function startsBlock(lines, idx) {
    var line = lines[idx] || "";
    if (!line.trim()) return true;
    if (/^\s*(```|~~~)/.test(line)) return true;
    if (/^\s{0,3}#{1,6}\s+/.test(line)) return true;
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) return true;
    if (/^\s{0,3}>\s?/.test(line)) return true;
    if (matchListItem(line)) return true;
    if (line.indexOf("|") !== -1 && isTableDelimiter(lines[idx + 1] || "")) return true;
    return false;
  }

  function renderBlocks(lines) {
    var html = "";
    var i = 0;

    while (i < lines.length) {
      var line = lines[i];

      if (!line.trim()) {
        i += 1;
        continue;
      }

      // Fenced code block.
      var fence = line.match(/^\s*(```|~~~)\s*([A-Za-z0-9_+-]*)\s*$/);
      if (fence) {
        var marker = fence[1];
        var lang = fence[2];
        var codeLines = [];
        i += 1;
        while (i < lines.length && !new RegExp("^\\s*" + marker.charAt(0) + "{3,}\\s*$").test(lines[i])) {
          codeLines.push(lines[i]);
          i += 1;
        }
        if (i < lines.length) i += 1;
        html += "<pre><code" + (lang ? ' class="language-' + escapeHtml(lang) + '"' : "") + ">" +
          escapeHtml(codeLines.join("\n")) + "</code></pre>\n";
        continue;
      }

      // Heading.
      var heading = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
      if (heading) {
        var level = heading[1].length;
        html += "<h" + level + ">" + renderInline(heading[2]) + "</h" + level + ">\n";
        i += 1;
        continue;
      }

      // Horizontal rule.
      if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
        html += "<hr>\n";
        i += 1;
        continue;
      }

      // Table.
      if (line.indexOf("|") !== -1 && isTableDelimiter(lines[i + 1] || "")) {
        var rows = [];
        var j = i + 2;
        while (j < lines.length && lines[j].trim() && lines[j].indexOf("|") !== -1) {
          rows.push(lines[j]);
          j += 1;
        }
        var tableHtml = renderTable(line, lines[i + 1], rows);
        if (tableHtml) {
          html += tableHtml + "\n";
          i = j;
          continue;
        }
      }

      // Blockquote.
      if (/^\s{0,3}>\s?/.test(line)) {
        var quoteLines = [];
        while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
          quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
          i += 1;
        }
        html += "<blockquote>\n" + renderBlocks(quoteLines) + "</blockquote>\n";
        continue;
      }

      // Lists.
      if (matchListItem(line)) {
        var list = parseList(lines, i);
        html += list.html + "\n";
        i = list.next;
        continue;
      }

      // Paragraph.
      var para = [];
      while (i < lines.length && lines[i].trim()) {
        if (para.length && startsBlock(lines, i)) break;
        para.push(lines[i].trim());
        i += 1;
      }
      html += "<p>" + para.map(renderInline).join("<br>") + "</p>\n";
    }

    return html;
  }

  function render(markdown) {
    if (markdown === null || markdown === undefined) return "";
    var text = String(markdown).replace(/\r\n?/g, "\n");
    return renderBlocks(text.split("\n"));
  }

  global.NepseMarkdown = {
    render: render,
    escapeHtml: escapeHtml
  };
})(typeof window !== "undefined" ? window : globalThis);
