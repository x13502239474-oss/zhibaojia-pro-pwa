/**
 * Safe recursive-descent arithmetic expression parser for Custom Formula Pricing.
 * Strictly NO eval() and NO new Function().
 *
 * Supported syntax:
 * - Numbers: 123, 45.67
 * - Operators: +, -, *, /, unary +, unary -
 * - Parentheses: ( ... )
 * - Functions: min(a, b), max(a, b), ceil(x), floor(x), round(x)
 * - Variables (English & Chinese aliases):
 *   width / 宽度, height / 高度, length / 长度, depth / 深度,
 *   qty / 数量, area / 实际面积, billingArea / 计费面积,
 *   unitPrice / 单价, accessoryTotal / 配件费用, processingFee / 加工费用,
 *   wasteRate / 损耗率, weight / 重量, volume / 体积
 */

export interface FormulaVariables {
  width: number;
  height: number;
  length: number;
  depth: number;
  qty: number;
  area: number;
  billingArea: number;
  unitPrice: number;
  accessoryTotal: number;
  processingFee: number;
  wasteRate: number;
  weight: number;
  volume: number;
}

export const FORMULA_VARIABLE_LIST: Array<{
  key: keyof FormulaVariables;
  alias: string;
  label: string;
  description: string;
}> = [
  { key: 'billingArea', alias: '计费面积', label: '计费面积(㎡)', description: '经进位与最低面积规则后的总面积' },
  { key: 'area', alias: '实际面积', label: '实际面积(㎡)', description: '实际总面积' },
  { key: 'unitPrice', alias: '单价', label: '材料单价(元)', description: '基础对外销售单价' },
  { key: 'qty', alias: '数量', label: '数量', description: '产品件数/樘数' },
  { key: 'width', alias: '宽度', label: '宽度(米)', description: '换算为米的单件宽度' },
  { key: 'height', alias: '高度', label: '高度(米)', description: '换算为米的单件高度' },
  { key: 'length', alias: '长度', label: '长度(米)', description: '换算为米的单件长度' },
  { key: 'depth', alias: '深度', label: '深度(米)', description: '换算为米的单件深度' },
  { key: 'accessoryTotal', alias: '配件费用', label: '配件费用(元)', description: '当前产品配件小计' },
  { key: 'processingFee', alias: '加工费用', label: '加工费用(元)', description: '当前产品加工费小计' },
  { key: 'wasteRate', alias: '损耗率', label: '损耗率(小数)', description: '如 5% 为 0.05' },
  { key: 'weight', alias: '重量', label: '总重量(kg)', description: '总重量（公斤）' },
  { key: 'volume', alias: '体积', label: '总体积(m³)', description: '总体积（立方米）' },
];

const ALIAS_MAP: Record<string, keyof FormulaVariables> = {
  width: 'width',
  宽度: 'width',
  宽: 'width',
  height: 'height',
  高度: 'height',
  高: 'height',
  length: 'length',
  长度: 'length',
  长: 'length',
  depth: 'depth',
  深度: 'depth',
  厚: 'depth',
  qty: 'qty',
  quantity: 'qty',
  数量: 'qty',
  area: 'area',
  面积: 'area',
  实际面积: 'area',
  billingarea: 'billingArea',
  计费面积: 'billingArea',
  unitprice: 'unitPrice',
  单价: 'unitPrice',
  材料单价: 'unitPrice',
  accessorytotal: 'accessoryTotal',
  配件费用: 'accessoryTotal',
  配件费: 'accessoryTotal',
  processingfee: 'processingFee',
  加工费用: 'processingFee',
  加工费: 'processingFee',
  wasterate: 'wasteRate',
  损耗率: 'wasteRate',
  weight: 'weight',
  重量: 'weight',
  volume: 'volume',
  体积: 'volume',
};

type TokenType = 'NUMBER' | 'IDENT' | 'OP' | 'LPAREN' | 'RPAREN' | 'COMMA' | 'EOF';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

const MAX_EXPRESSION_LENGTH = 300;

function tokenize(input: string): Token[] {
  if (input.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`公式长度不能超过 ${MAX_EXPRESSION_LENGTH} 个字符`);
  }

  // Normalize full-width Chinese math symbols to ASCII
  const normalized = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/，/g, ',')
    .replace(/＋/g, '+')
    .replace(/－/g, '-');

  const tokens: Token[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      let dotCount = 0;
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        if (normalized[i] === '.') dotCount++;
        i++;
      }
      if (dotCount > 1) {
        throw new Error(`第 ${start + 1} 位附近存在非法小数点`);
      }
      const numStr = normalized.slice(start, i);
      if (numStr === '.') {
        throw new Error(`第 ${start + 1} 位存在孤立小数点`);
      }
      tokens.push({ type: 'NUMBER', value: numStr, pos: start });
      continue;
    }

    if (/[a-zA-Z_\u4e00-\u9fa5]/.test(ch)) {
      const start = i;
      while (i < normalized.length && /[a-zA-Z0-9_\u4e00-\u9fa5]/.test(normalized[i])) {
        i++;
      }
      tokens.push({ type: 'IDENT', value: normalized.slice(start, i), pos: start });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'OP', value: ch, pos: i });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: ch, pos: i });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ch, pos: i });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'COMMA', value: ch, pos: i });
      i++;
      continue;
    }

    throw new Error(`公式包含不支持的字符 "${ch}"（位置 ${i + 1}）`);
  }

  tokens.push({ type: 'EOF', value: '', pos: normalized.length });
  return tokens;
}

class FormulaEvaluator {
  private tokens: Token[];
  private pos = 0;
  private vars: FormulaVariables;

  constructor(tokens: Token[], vars: FormulaVariables) {
    this.tokens = tokens;
    this.vars = vars;
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  public evaluate(): number {
    if (this.peek().type === 'EOF') {
      throw new Error('请输入计价公式');
    }
    const result = this.parseAddSub();
    if (this.peek().type !== 'EOF') {
      throw new Error(`公式末尾存在多余符号 "${this.peek().value}"`);
    }
    if (!Number.isFinite(result)) {
      throw new Error('公式计算结果无效（可能存在除以 0）');
    }
    return result;
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  private parseMulDiv(): number {
    let left = this.parseUnary();
    while (this.peek().type === 'OP' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.consume().value;
      const right = this.parseUnary();
      if (op === '/') {
        if (Math.abs(right) < 1e-12) {
          throw new Error('公式计算中除数不能为 0');
        }
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  private parseUnary(): number {
    if (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const val = this.parseUnary();
      return op === '-' ? -val : val;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const tok = this.peek();

    if (tok.type === 'NUMBER') {
      this.consume();
      return Number(tok.value);
    }

    if (tok.type === 'LPAREN') {
      this.consume();
      const val = this.parseAddSub();
      if (this.peek().type !== 'RPAREN') {
        throw new Error('括号未正确闭合，缺少 ")"');
      }
      this.consume();
      return val;
    }

    if (tok.type === 'IDENT') {
      const name = this.consume().value;
      const lower = name.toLowerCase();

      // Check function call
      if (this.peek().type === 'LPAREN') {
        this.consume(); // '('
        const args: number[] = [];
        if (this.peek().type !== 'RPAREN') {
          args.push(this.parseAddSub());
          while (this.peek().type === 'COMMA') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek().type !== 'RPAREN') {
          throw new Error(`函数 ${name} 缺少闭合括号 ")"`);
        }
        this.consume(); // ')'
        return this.evalFunction(lower, args);
      }

      // Variable lookup
      const varKey = ALIAS_MAP[lower] || ALIAS_MAP[name];
      if (!varKey) {
        throw new Error(`未知变量 "${name}"，请从右侧变量列表中选择`);
      }
      return this.vars[varKey];
    }

    throw new Error(`公式语法错误，意外符号 "${tok.value || '结束'}"`);
  }

  private evalFunction(fn: string, args: number[]): number {
    switch (fn) {
      case 'min':
        if (args.length < 2) throw new Error('min 函数至少需要 2 个参数');
        return Math.min(...args);
      case 'max':
        if (args.length < 2) throw new Error('max 函数至少需要 2 个参数');
        return Math.max(...args);
      case 'ceil':
        if (args.length !== 1) throw new Error('ceil 函数需要 1 个参数');
        return Math.ceil(args[0]);
      case 'floor':
        if (args.length !== 1) throw new Error('floor 函数需要 1 个参数');
        return Math.floor(args[0]);
      case 'round':
        if (args.length !== 1) throw new Error('round 函数需要 1 个参数');
        return Math.round(args[0]);
      default:
        throw new Error(`不支持的函数 "${fn}"，可用函数：min, max, ceil, floor, round`);
    }
  }
}

export interface FormulaEvalResult {
  ok: boolean;
  value: number;
  error?: string;
}

export function evaluateCustomFormula(expression: string, vars: FormulaVariables): FormulaEvalResult {
  try {
    const tokens = tokenize(expression);
    const evaluator = new FormulaEvaluator(tokens, vars);
    const raw = evaluator.evaluate();
    return { ok: true, value: raw };
  } catch (err) {
    return {
      ok: false,
      value: 0,
      error: err instanceof Error ? err.message : '公式解析失败',
    };
  }
}
