// sources: d9970ba37b57adf30cd385f09b71fe2ddd7326198b2d2632ac17ada2a36ad8ed
// npm:bignumber.js/10.0.2/dist/bignumber.mjs
var BigNumber = clone();
var isNumeric = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
var mathceil = Math.ceil;
var mathfloor = Math.floor;
var bignumberError = "[BigNumber Error] ";
var BASE = 1e14;
var LOG_BASE = 14;
var MAX_SAFE_INTEGER = 9007199254740991;
var POWS_TEN = [
  1,
  10,
  100,
  1e3,
  1e4,
  1e5,
  1e6,
  1e7,
  1e8,
  1e9,
  1e10,
  1e11,
  1e12,
  1e13
];
var SQRT_BASE = 1e7;
var MAX = 1e9;
function clone(configObject) {
  var div, convertBase, parseUnusualNumeric, P = BigNumber2.prototype = {
    constructor: BigNumber2,
    toString: null,
    valueOf: null
  }, ONE = new BigNumber2(1), DECIMAL_PLACES = 20, ROUNDING_MODE = 4, TO_EXP_NEG = -7, TO_EXP_POS = 21, MIN_EXP = -1e7, MAX_EXP = 1e7, CRYPTO = false, MODULO_MODE = 1, POW_PRECISION = 0, FORMAT = {
    prefix: "",
    groupSize: 3,
    secondaryGroupSize: 0,
    groupSeparator: ",",
    decimalSeparator: ".",
    fractionGroupSize: 0,
    fractionGroupSeparator: "\xA0",
    suffix: ""
  }, ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
  function BigNumber2(v, b) {
    var alphabet, c, caseChanged, e, i, len, str2, t, x = this;
    if (!(x instanceof BigNumber2)) return new BigNumber2(v, b);
    t = typeof v;
    if (b == null) {
      if (isBigNumber(v)) {
        x.s = v.s;
        if (!v.c || v.e > MAX_EXP) {
          x.c = x.e = null;
        } else if (v.e < MIN_EXP) {
          x.c = [
            x.e = 0
          ];
        } else {
          x.e = v.e;
          x.c = v.c.slice();
        }
        return;
      }
      if (t == "number") {
        if (v * 0 != 0) {
          x.s = isNaN(v) ? null : v < 0 ? -1 : 1;
          x.c = x.e = null;
          return;
        }
        x.s = 1 / v < 0 ? (v = -v, -1) : 1;
        if (v === ~~v) {
          for (e = 0, i = v; i >= 10; i /= 10, e++) ;
          if (e > MAX_EXP) {
            x.c = x.e = null;
          } else {
            x.e = e;
            x.c = [
              v
            ];
          }
          return;
        }
        str2 = String(v);
      } else {
        if (t == "string") {
          str2 = v;
          if (!isNumeric.test(str2)) {
            return parseUnusualNumeric(x, str2);
          }
        } else if (t == "bigint") {
          str2 = String(v);
        } else {
          throw Error(bignumberError + "Invalid argument: " + v);
        }
        x.s = str2.charCodeAt(0) == 45 ? (str2 = str2.slice(1), -1) : 1;
      }
      if ((e = str2.indexOf(".")) > -1) str2 = str2.replace(".", "");
      if ((i = str2.search(/e/i)) > 0) {
        if (e < 0) e = i;
        e += +str2.slice(i + 1);
        str2 = str2.substring(0, i);
      } else if (e < 0) {
        e = str2.length;
      }
    } else {
      if (t != "string") {
        throw Error(bignumberError + "String expected: " + v);
      }
      intCheck(b, 2, ALPHABET.length, "Base");
      str2 = v;
      x.s = str2.charCodeAt(0) === 45 ? (str2 = str2.slice(1), -1) : 1;
      alphabet = ALPHABET.slice(0, b);
      e = i = 0;
      for (len = str2.length; i < len; i++) {
        if (alphabet.indexOf(c = str2.charAt(i)) < 0) {
          if (c == ".") {
            if (i > e) {
              e = len;
              continue;
            }
          } else if (!caseChanged) {
            if (str2 == str2.toUpperCase() && (str2 = str2.toLowerCase()) || str2 == str2.toLowerCase() && (str2 = str2.toUpperCase())) {
              caseChanged = true;
              i = -1;
              e = 0;
              continue;
            }
          }
          return parseUnusualNumeric(x, v, b);
        }
      }
      str2 = convertBase(str2, b, 10, x.s);
      if ((e = str2.indexOf(".")) > -1) str2 = str2.replace(".", "");
      else e = str2.length;
    }
    for (i = 0; str2.charCodeAt(i) === 48; i++) ;
    for (len = str2.length; str2.charCodeAt(--len) === 48; ) ;
    if (str2 = str2.slice(i, ++len)) {
      len -= i;
      e = e - i - 1;
      if (e > MAX_EXP) {
        x.c = x.e = null;
      } else if (e < MIN_EXP) {
        x.c = [
          x.e = 0
        ];
      } else {
        x.e = e;
        x.c = [];
        i = (e + 1) % LOG_BASE;
        if (e < 0) i += LOG_BASE;
        if (i < len) {
          if (i) x.c.push(+str2.slice(0, i));
          for (len -= LOG_BASE; i < len; ) {
            x.c.push(+str2.slice(i, i += LOG_BASE));
          }
          i = LOG_BASE - (str2 = str2.slice(i)).length;
        } else {
          i -= len;
        }
        for (; i--; str2 += "0") ;
        x.c.push(+str2);
      }
    } else {
      x.c = [
        x.e = 0
      ];
    }
  }
  BigNumber2.clone = clone;
  BigNumber2.ROUND_UP = 0;
  BigNumber2.ROUND_DOWN = 1;
  BigNumber2.ROUND_CEIL = 2;
  BigNumber2.ROUND_FLOOR = 3;
  BigNumber2.ROUND_HALF_UP = 4;
  BigNumber2.ROUND_HALF_DOWN = 5;
  BigNumber2.ROUND_HALF_EVEN = 6;
  BigNumber2.ROUND_HALF_CEIL = 7;
  BigNumber2.ROUND_HALF_FLOOR = 8;
  BigNumber2.EUCLID = 9;
  BigNumber2.config = BigNumber2.set = function(obj) {
    var p, v;
    if (obj != null) {
      if (typeof obj == "object") {
        if (obj.hasOwnProperty(p = "DECIMAL_PLACES")) {
          v = obj[p];
          intCheck(v, 0, MAX, p);
          DECIMAL_PLACES = v;
        }
        if (obj.hasOwnProperty(p = "ROUNDING_MODE")) {
          v = obj[p];
          intCheck(v, 0, 8, p);
          ROUNDING_MODE = v;
        }
        if (obj.hasOwnProperty(p = "EXPONENTIAL_AT")) {
          v = obj[p];
          if (v && v.pop) {
            intCheck(v[0], -MAX, 0, p);
            intCheck(v[1], 0, MAX, p);
            TO_EXP_NEG = v[0];
            TO_EXP_POS = v[1];
          } else {
            intCheck(v, -MAX, MAX, p);
            TO_EXP_NEG = -(TO_EXP_POS = v < 0 ? -v : v);
          }
        }
        if (obj.hasOwnProperty(p = "RANGE")) {
          v = obj[p];
          if (v && v.pop) {
            intCheck(v[0], -MAX, -1, p);
            intCheck(v[1], 1, MAX, p);
            MIN_EXP = v[0];
            MAX_EXP = v[1];
          } else {
            intCheck(v, -MAX, MAX, p);
            if (v) {
              MIN_EXP = -(MAX_EXP = v < 0 ? -v : v);
            } else {
              throw Error(bignumberError + p + " cannot be zero: " + v);
            }
          }
        }
        if (obj.hasOwnProperty(p = "CRYPTO")) {
          v = obj[p];
          if (v === !!v) {
            if (v) {
              if (typeof crypto != "undefined" && crypto && (crypto.getRandomValues || crypto.randomBytes)) {
                CRYPTO = v;
              } else {
                CRYPTO = !v;
                throw Error(bignumberError + "crypto unavailable");
              }
            } else {
              CRYPTO = v;
            }
          } else {
            throw Error(bignumberError + p + " not true or false: " + v);
          }
        }
        if (obj.hasOwnProperty(p = "MODULO_MODE")) {
          v = obj[p];
          intCheck(v, 0, 9, p);
          MODULO_MODE = v;
        }
        if (obj.hasOwnProperty(p = "POW_PRECISION")) {
          v = obj[p];
          intCheck(v, 0, MAX, p);
          POW_PRECISION = v;
        }
        if (obj.hasOwnProperty(p = "FORMAT")) {
          v = obj[p];
          if (typeof v == "object") FORMAT = v;
          else throw Error(bignumberError + p + " not an object: " + v);
        }
        if (obj.hasOwnProperty(p = "ALPHABET")) {
          v = obj[p];
          if (typeof v == "string" && !/^.?$|[+\-.\s]|(.).*\1/.test(v)) {
            ALPHABET = v;
          } else {
            throw Error(bignumberError + p + " invalid: " + v);
          }
        }
      } else {
        throw Error(bignumberError + "Object expected: " + obj);
      }
    }
    return {
      DECIMAL_PLACES,
      ROUNDING_MODE,
      EXPONENTIAL_AT: [
        TO_EXP_NEG,
        TO_EXP_POS
      ],
      RANGE: [
        MIN_EXP,
        MAX_EXP
      ],
      CRYPTO,
      MODULO_MODE,
      POW_PRECISION,
      FORMAT,
      ALPHABET
    };
  };
  BigNumber2.isBigNumber = function(v) {
    if (!isBigNumber(v)) return false;
    var i, n, c = v.c, e = v.e, s = v.s;
    if ({}.toString.call(c) != "[object Array]") {
      return c === null && e === null && (s === null || s === 1 || s === -1);
    }
    if (s !== 1 && s !== -1 || e < -MAX || e > MAX || e !== mathfloor(e)) {
      return false;
    }
    if (c[0] === 0) {
      return e === 0 && c.length === 1;
    }
    i = (e + 1) % LOG_BASE;
    if (i < 1) i += LOG_BASE;
    if (String(c[0]).length !== i) {
      return false;
    }
    for (i = 0; i < c.length; i++) {
      n = c[i];
      if (n < 0 || n >= BASE || n !== mathfloor(n)) return false;
    }
    return n !== 0;
  };
  BigNumber2.maximum = BigNumber2.max = function() {
    return maxOrMin(arguments, -1);
  };
  BigNumber2.minimum = BigNumber2.min = function() {
    return maxOrMin(arguments, 1);
  };
  BigNumber2.random = function() {
    var pow2_53 = 9007199254740992;
    var random53bitInt = Math.random() * pow2_53 & 2097151 ? function() {
      return mathfloor(Math.random() * pow2_53);
    } : function() {
      return (Math.random() * 1073741824 | 0) * 8388608 + (Math.random() * 8388608 | 0);
    };
    return function(dp) {
      var a, b, e, k, v, i = 0, c = [], rand = new BigNumber2(ONE);
      if (dp == null) dp = DECIMAL_PLACES;
      else intCheck(dp, 0, MAX);
      k = mathceil(dp / LOG_BASE);
      if (CRYPTO) {
        if (crypto.getRandomValues) {
          a = crypto.getRandomValues(new Uint32Array(k *= 2));
          for (; i < k; ) {
            v = a[i] * 131072 + (a[i + 1] >>> 11);
            if (v >= 9e15) {
              b = crypto.getRandomValues(new Uint32Array(2));
              a[i] = b[0];
              a[i + 1] = b[1];
            } else {
              c.push(v % 1e14);
              i += 2;
            }
          }
          i = k / 2;
        } else if (crypto.randomBytes) {
          a = crypto.randomBytes(k *= 7);
          for (; i < k; ) {
            v = (a[i] & 31) * 281474976710656 + a[i + 1] * 1099511627776 + a[i + 2] * 4294967296 + a[i + 3] * 16777216 + (a[i + 4] << 16) + (a[i + 5] << 8) + a[i + 6];
            if (v >= 9e15) {
              crypto.randomBytes(7).copy(a, i);
            } else {
              c.push(v % 1e14);
              i += 7;
            }
          }
          i = k / 7;
        } else {
          CRYPTO = false;
          throw Error(bignumberError + "crypto unavailable");
        }
      }
      if (!CRYPTO) {
        for (; i < k; ) {
          v = random53bitInt();
          if (v < 9e15) c[i++] = v % 1e14;
        }
      }
      k = c[--i];
      dp %= LOG_BASE;
      if (k && dp) {
        v = POWS_TEN[LOG_BASE - dp];
        c[i] = mathfloor(k / v) * v;
      }
      for (; c[i] === 0; c.pop(), i--) ;
      if (i < 0) {
        c = [
          e = 0
        ];
      } else {
        for (e = -1; c[0] === 0; c.splice(0, 1), e -= LOG_BASE) ;
        for (i = 1, v = c[0]; v >= 10; v /= 10, i++) ;
        if (i < LOG_BASE) e -= LOG_BASE - i;
      }
      rand.e = e;
      rand.c = c;
      return rand;
    };
  }();
  BigNumber2.sum = function() {
    var i = 1, args = arguments, sum = new BigNumber2(args[0]);
    for (; i < args.length; ) sum = sum.plus(args[i++]);
    return sum;
  };
  convertBase = /* @__PURE__ */ function() {
    var decimal = "0123456789";
    function toBaseOut(str2, baseIn, baseOut, alphabet) {
      var j, arr = [
        0
      ], arrL, i = 0, len = str2.length;
      for (; i < len; ) {
        for (arrL = arr.length; arrL--; arr[arrL] *= baseIn) ;
        arr[0] += alphabet.indexOf(str2.charAt(i++));
        for (j = 0; j < arr.length; j++) {
          if (arr[j] > baseOut - 1) {
            if (arr[j + 1] == null) arr[j + 1] = 0;
            arr[j + 1] += arr[j] / baseOut | 0;
            arr[j] %= baseOut;
          }
        }
      }
      return arr.reverse();
    }
    return function(str2, baseIn, baseOut, sign, callerIsToString) {
      var alphabet, d, e, k, r, x, xc, y, i = str2.indexOf("."), dp = DECIMAL_PLACES, rm = ROUNDING_MODE;
      if (i >= 0) {
        k = POW_PRECISION;
        POW_PRECISION = 0;
        str2 = str2.replace(".", "");
        y = new BigNumber2(baseIn);
        x = y.pow(str2.length - i);
        POW_PRECISION = k;
        y.c = toBaseOut(toFixedPoint(coeffToString(x.c), x.e, "0"), 10, baseOut, decimal);
        y.e = y.c.length;
      }
      xc = toBaseOut(str2, baseIn, baseOut, callerIsToString ? (alphabet = ALPHABET, decimal) : (alphabet = decimal, ALPHABET));
      e = k = xc.length;
      for (; xc[--k] == 0; xc.pop()) ;
      if (!xc[0]) return alphabet.charAt(0);
      if (i < 0) {
        --e;
      } else {
        x.c = xc;
        x.e = e;
        x.s = sign;
        x = div(x, y, dp, rm, baseOut);
        xc = x.c;
        r = x.r;
        e = x.e;
      }
      d = e + dp + 1;
      i = xc[d];
      k = baseOut / 2;
      r = r || d < 0 || xc[d + 1] != null;
      r = rm < 4 ? (i != null || r) && (rm == 0 || rm == (x.s < 0 ? 3 : 2)) : i > k || i == k && (rm == 4 || r || rm == 6 && xc[d - 1] & 1 || rm == (x.s < 0 ? 8 : 7));
      if (d < 1 || !xc[0]) {
        str2 = r ? toFixedPoint(alphabet.charAt(1), -dp, alphabet.charAt(0)) : alphabet.charAt(0);
      } else {
        xc.length = d;
        if (r) {
          for (--baseOut; ++xc[--d] > baseOut; ) {
            xc[d] = 0;
            if (!d) {
              ++e;
              xc = [
                1
              ].concat(xc);
            }
          }
        }
        for (k = xc.length; !xc[--k]; ) ;
        for (i = 0, str2 = ""; i <= k; str2 += alphabet.charAt(xc[i++])) ;
        str2 = toFixedPoint(str2, e, alphabet.charAt(0));
      }
      return str2;
    };
  }();
  div = /* @__PURE__ */ function() {
    function multiply(x, k, base) {
      var m, temp, xlo, xhi, carry = 0, i = x.length, klo = k % SQRT_BASE, khi = k / SQRT_BASE | 0;
      for (x = x.slice(); i--; ) {
        xlo = x[i] % SQRT_BASE;
        xhi = x[i] / SQRT_BASE | 0;
        m = khi * xlo + xhi * klo;
        temp = klo * xlo + m % SQRT_BASE * SQRT_BASE + carry;
        carry = (temp / base | 0) + (m / SQRT_BASE | 0) + khi * xhi;
        x[i] = temp % base;
      }
      if (carry) x = [
        carry
      ].concat(x);
      return x;
    }
    function compare2(a, b, aL, bL) {
      var i, cmp;
      if (aL != bL) {
        cmp = aL > bL ? 1 : -1;
      } else {
        for (i = cmp = 0; i < aL; i++) {
          if (a[i] != b[i]) {
            cmp = a[i] > b[i] ? 1 : -1;
            break;
          }
        }
      }
      return cmp;
    }
    function subtract(a, b, aL, base) {
      var i = 0;
      for (; aL--; ) {
        a[aL] -= i;
        i = a[aL] < b[aL] ? 1 : 0;
        a[aL] = i * base + a[aL] - b[aL];
      }
      for (; !a[0] && a.length > 1; a.splice(0, 1)) ;
    }
    return function(x, y, dp, rm, base) {
      var cmp, e, i, more, n, prod, prodL, q, qc, rem, remL, rem0, xi, xL, yc0, yL, yz, s = x.s == y.s ? 1 : -1, xc = x.c, yc = y.c;
      if (!xc || !xc[0] || !yc || !yc[0]) {
        return new BigNumber2(
          // Return NaN if either NaN, or both Infinity or 0.
          !x.s || !y.s || (xc ? yc && xc[0] == yc[0] : !yc) ? NaN : (
            // Return ±0 if x is ±0 or y is ±Infinity, or return ±Infinity as y is ±0.
            xc && xc[0] == 0 || !yc ? s * 0 : s / 0
          )
        );
      }
      q = new BigNumber2(s);
      qc = q.c = [];
      e = x.e - y.e;
      s = dp + e + 1;
      if (!base) {
        base = BASE;
        e = bitFloor(x.e / LOG_BASE) - bitFloor(y.e / LOG_BASE);
        s = s / LOG_BASE | 0;
      }
      for (i = 0; yc[i] == (xc[i] || 0); i++) ;
      if (yc[i] > (xc[i] || 0)) e--;
      if (s < 0) {
        qc.push(1);
        more = true;
      } else {
        xL = xc.length;
        yL = yc.length;
        i = 0;
        s += 2;
        n = mathfloor(base / (yc[0] + 1));
        if (n > 1) {
          yc = multiply(yc, n, base);
          xc = multiply(xc, n, base);
          yL = yc.length;
          xL = xc.length;
        }
        xi = yL;
        rem = xc.slice(0, yL);
        remL = rem.length;
        for (; remL < yL; rem[remL++] = 0) ;
        yz = yc.slice();
        yz = [
          0
        ].concat(yz);
        yc0 = yc[0];
        if (yc[1] >= base / 2) yc0++;
        do {
          n = 0;
          cmp = compare2(yc, rem, yL, remL);
          if (cmp < 0) {
            rem0 = rem[0];
            if (yL != remL) rem0 = rem0 * base + (rem[1] || 0);
            n = mathfloor(rem0 / yc0);
            if (n > 1) {
              if (n >= base) n = base - 1;
              prod = multiply(yc, n, base);
              prodL = prod.length;
              remL = rem.length;
              while (compare2(prod, rem, prodL, remL) == 1) {
                n--;
                subtract(prod, yL < prodL ? yz : yc, prodL, base);
                prodL = prod.length;
                cmp = 1;
              }
            } else {
              if (n == 0) {
                cmp = n = 1;
              }
              prod = yc.slice();
              prodL = prod.length;
            }
            if (prodL < remL) prod = [
              0
            ].concat(prod);
            subtract(rem, prod, remL, base);
            remL = rem.length;
            if (cmp == -1) {
              while (compare2(yc, rem, yL, remL) < 1) {
                n++;
                subtract(rem, yL < remL ? yz : yc, remL, base);
                remL = rem.length;
              }
            }
          } else if (cmp === 0) {
            n++;
            rem = [
              0
            ];
          }
          qc[i++] = n;
          if (rem[0]) {
            rem[remL++] = xc[xi] || 0;
          } else {
            rem = [
              xc[xi]
            ];
            remL = 1;
          }
        } while ((xi++ < xL || rem[0] != null) && s--);
        more = rem[0] != null;
        if (!qc[0]) qc.splice(0, 1);
      }
      if (base == BASE) {
        for (i = 1, s = qc[0]; s >= 10; s /= 10, i++) ;
        round(q, dp + (q.e = i + e * LOG_BASE - 1) + 1, rm, more);
      } else {
        q.e = e;
        q.r = +more;
      }
      return q;
    };
  }();
  function format(n, i, rm, id) {
    var c0, e, ne, len, str2;
    if (rm == null) rm = ROUNDING_MODE;
    else intCheck(rm, 0, 8);
    if (!n.c) return n.toString();
    c0 = n.c[0];
    ne = n.e;
    if (i == null) {
      str2 = coeffToString(n.c);
      str2 = id == 1 || id == 2 && (ne <= TO_EXP_NEG || ne >= TO_EXP_POS) ? toExponential(str2, ne) : toFixedPoint(str2, ne, "0");
    } else {
      n = round(new BigNumber2(n), i, rm);
      e = n.e;
      str2 = coeffToString(n.c);
      len = str2.length;
      if (id == 1 || id == 2 && (i <= e || e <= TO_EXP_NEG)) {
        for (; len < i; str2 += "0", len++) ;
        str2 = toExponential(str2, e);
      } else {
        i -= ne + (id === 2 && e > ne);
        str2 = toFixedPoint(str2, e, "0");
        if (e + 1 > len) {
          if (--i > 0) for (str2 += "."; i--; str2 += "0") ;
        } else {
          i += e - len;
          if (i > 0) {
            if (e + 1 == len) str2 += ".";
            for (; i--; str2 += "0") ;
          }
        }
      }
    }
    return n.s < 0 && c0 ? "-" + str2 : str2;
  }
  function isBigNumber(v) {
    return v instanceof BigNumber2 || !!v && v._isBigNumber === true;
  }
  function maxOrMin(args, n) {
    var k, y, i = 1, x = new BigNumber2(args[0]);
    for (; i < args.length; i++) {
      y = new BigNumber2(args[i]);
      if (!y.s || (k = compare(x, y)) === n || k === 0 && x.s === n) {
        x = y;
      }
    }
    return x;
  }
  function normalise(n, c, e) {
    var i = 1, j = c.length;
    for (; !c[--j]; c.pop()) ;
    for (j = c[0]; j >= 10; j /= 10, i++) ;
    if ((e = i + e * LOG_BASE - 1) > MAX_EXP) {
      n.c = n.e = null;
    } else if (e < MIN_EXP) {
      n.c = [
        n.e = 0
      ];
    } else {
      n.e = e;
      n.c = c;
    }
    return n;
  }
  parseUnusualNumeric = /* @__PURE__ */ function() {
    var basePrefix = /^(-?)0([xbo])(?=\w[\w.]*$)/i, dotAfter = /^([^.]+)\.$/, dotBefore = /^\.([^.]+)$/, isInfinityOrNaN = /^-?(Infinity|NaN)$/, whitespaceOrPlus = /^\s*\+(?=[\w.])|^\s+|\s+$/g;
    return function(x, str2, b) {
      var base, s = str2.replace(whitespaceOrPlus, "");
      if (isInfinityOrNaN.test(s)) {
        x.s = isNaN(s) ? null : s < 0 ? -1 : 1;
        x.c = x.e = null;
        return;
      }
      s = s.replace(basePrefix, function(m, p1, p2) {
        base = (p2 = p2.toLowerCase()) == "x" ? 16 : p2 == "b" ? 2 : 8;
        return !b || b == base ? p1 : m;
      });
      if (b) {
        base = b;
        s = s.replace(dotAfter, "$1").replace(dotBefore, "0.$1");
      }
      if (str2 != s) return new BigNumber2(s, base);
      throw Error(bignumberError + "Not a" + (b ? " base " + b : "") + " number: " + str2);
    };
  }();
  function round(x, sd, rm, r) {
    var d, i, j, k, n, ni, rd, xc = x.c, pows10 = POWS_TEN;
    if (xc) {
      out: {
        for (d = 1, k = xc[0]; k >= 10; k /= 10, d++) ;
        i = sd - d;
        if (i < 0) {
          i += LOG_BASE;
          j = sd;
          n = xc[ni = 0];
          rd = mathfloor(n / pows10[d - j - 1] % 10);
        } else {
          ni = mathceil((i + 1) / LOG_BASE);
          if (ni >= xc.length) {
            if (r) {
              for (; xc.length <= ni; xc.push(0)) ;
              n = rd = 0;
              d = 1;
              i %= LOG_BASE;
              j = i - LOG_BASE + 1;
            } else {
              break out;
            }
          } else {
            n = k = xc[ni];
            for (d = 1; k >= 10; k /= 10, d++) ;
            i %= LOG_BASE;
            j = i - LOG_BASE + d;
            rd = j < 0 ? 0 : mathfloor(n / pows10[d - j - 1] % 10);
          }
        }
        r = r || sd < 0 || // Are there any non-zero digits after the rounding digit?
        // The expression  n % pows10[d - j - 1]  returns all digits of n to the right
        // of the digit at j, e.g. if n is 908714 and j is 2, the expression gives 714.
        xc[ni + 1] != null || (j < 0 ? n : n % pows10[d - j - 1]);
        r = rm < 4 ? (rd || r) && (rm == 0 || rm == (x.s < 0 ? 3 : 2)) : rd > 5 || rd == 5 && (rm == 4 || r || rm == 6 && // Check whether the digit to the left of the rounding digit is odd.
        (i > 0 ? j > 0 ? n / pows10[d - j] : 0 : xc[ni - 1]) % 10 & 1 || rm == (x.s < 0 ? 8 : 7));
        if (sd < 1 || !xc[0]) {
          xc.length = 0;
          if (r) {
            sd -= x.e + 1;
            xc[0] = pows10[(LOG_BASE - sd % LOG_BASE) % LOG_BASE];
            x.e = -sd || 0;
          } else {
            xc[0] = x.e = 0;
          }
          return x;
        }
        if (i == 0) {
          xc.length = ni;
          k = 1;
          ni--;
        } else {
          xc.length = ni + 1;
          k = pows10[LOG_BASE - i];
          xc[ni] = j > 0 ? mathfloor(n / pows10[d - j] % pows10[j]) * k : 0;
        }
        if (r) {
          for (; ; ) {
            if (ni == 0) {
              for (i = 1, j = xc[0]; j >= 10; j /= 10, i++) ;
              j = xc[0] += k;
              for (k = 1; j >= 10; j /= 10, k++) ;
              if (i != k) {
                x.e++;
                if (xc[0] == BASE) xc[0] = 1;
              }
              break;
            } else {
              xc[ni] += k;
              if (xc[ni] != BASE) break;
              xc[ni--] = 0;
              k = 1;
            }
          }
        }
        for (i = xc.length; xc[--i] === 0; xc.pop()) ;
      }
      if (x.e > MAX_EXP) {
        x.c = x.e = null;
      } else if (x.e < MIN_EXP) {
        x.c = [
          x.e = 0
        ];
      }
    }
    return x;
  }
  function valueOf(n) {
    var str2, e = n.e;
    if (e === null) return n.toString();
    str2 = coeffToString(n.c);
    str2 = e <= TO_EXP_NEG || e >= TO_EXP_POS ? toExponential(str2, e) : toFixedPoint(str2, e, "0");
    return n.s < 0 ? "-" + str2 : str2;
  }
  P.absoluteValue = P.abs = function() {
    var x = new BigNumber2(this);
    if (x.s < 0) x.s = 1;
    return x;
  };
  P.comparedTo = function(y, b) {
    return compare(this, new BigNumber2(y, b));
  };
  P.decimalPlaces = P.dp = function(dp, rm) {
    var c, n, v, x = this;
    if (dp != null) {
      intCheck(dp, 0, MAX);
      if (rm == null) rm = ROUNDING_MODE;
      else intCheck(rm, 0, 8);
      return round(new BigNumber2(x), dp + x.e + 1, rm);
    }
    if (!(c = x.c)) return null;
    n = ((v = c.length - 1) - bitFloor(this.e / LOG_BASE)) * LOG_BASE;
    if (v = c[v]) for (; v % 10 == 0; v /= 10, n--) ;
    if (n < 0) n = 0;
    return n;
  };
  P.dividedBy = P.div = function(y, b) {
    return div(this, new BigNumber2(y, b), DECIMAL_PLACES, ROUNDING_MODE);
  };
  P.dividedToIntegerBy = P.idiv = function(y, b) {
    return div(this, new BigNumber2(y, b), 0, 1);
  };
  P.exponentiatedBy = P.pow = function(n, m) {
    var half, isModExp, i, k, more, nIsBig, nIsNeg, nIsOdd, y, x = this;
    n = new BigNumber2(n);
    if (n.c && !n.isInteger()) {
      throw Error(bignumberError + "Exponent not an integer: " + valueOf(n));
    }
    if (m != null) m = new BigNumber2(m);
    nIsBig = n.e > 14;
    if (!x.c || !x.c[0] || x.c[0] == 1 && !x.e && x.c.length == 1 || !n.c || !n.c[0]) {
      y = new BigNumber2(Math.pow(+valueOf(x), nIsBig ? n.s * (2 - isOdd(n)) : +valueOf(n)));
      return m ? y.mod(m) : y;
    }
    nIsNeg = n.s < 0;
    if (m) {
      if (m.c ? !m.c[0] : !m.s) return new BigNumber2(NaN);
      isModExp = !nIsNeg && x.isInteger() && m.isInteger();
      if (isModExp) x = x.mod(m);
    } else if (n.e > 9 && (x.e > 0 || x.e < -1 || (x.e == 0 ? x.c[0] > 1 || nIsBig && x.c[1] >= 24e7 : x.c[0] < 8e13 || nIsBig && x.c[0] <= 9999975e7))) {
      k = x.s < 0 && isOdd(n) ? -0 : 0;
      if (x.e > -1) k = 1 / k;
      return new BigNumber2(nIsNeg ? 1 / k : k);
    } else if (POW_PRECISION) {
      k = mathceil(POW_PRECISION / LOG_BASE + 2);
    }
    if (nIsBig) {
      half = new BigNumber2(0.5);
      if (nIsNeg) n.s = 1;
      nIsOdd = isOdd(n);
    } else {
      i = Math.abs(+valueOf(n));
      nIsOdd = i % 2;
    }
    y = new BigNumber2(ONE);
    for (; ; ) {
      if (nIsOdd) {
        y = y.times(x);
        if (!y.c) break;
        if (k) {
          if (y.c.length > k) y.c.length = k;
        } else if (isModExp) {
          y = y.mod(m);
        }
      }
      if (i) {
        i = mathfloor(i / 2);
        if (i === 0) break;
        nIsOdd = i % 2;
      } else {
        n = n.times(half);
        round(n, n.e + 1, 1);
        if (n.e > 14) {
          nIsOdd = isOdd(n);
        } else {
          i = +valueOf(n);
          if (i === 0) break;
          nIsOdd = i % 2;
        }
      }
      x = x.times(x);
      if (k) {
        if (x.c && x.c.length > k) x.c.length = k;
      } else if (isModExp) {
        x = x.mod(m);
      }
    }
    if (isModExp) return y;
    if (nIsNeg) y = ONE.div(y);
    return m ? y.mod(m) : k ? round(y, POW_PRECISION, ROUNDING_MODE, more) : y;
  };
  P.integerValue = function(rm) {
    var n = new BigNumber2(this);
    if (rm == null) rm = ROUNDING_MODE;
    else intCheck(rm, 0, 8);
    return round(n, n.e + 1, rm);
  };
  P.isEqualTo = P.eq = function(y, b) {
    return compare(this, new BigNumber2(y, b)) === 0;
  };
  P.isFinite = function() {
    return !!this.c;
  };
  P.isGreaterThan = P.gt = function(y, b) {
    return compare(this, new BigNumber2(y, b)) > 0;
  };
  P.isGreaterThanOrEqualTo = P.gte = function(y, b) {
    return (b = compare(this, new BigNumber2(y, b))) === 1 || b === 0;
  };
  P.isInteger = function() {
    return !!this.c && bitFloor(this.e / LOG_BASE) > this.c.length - 2;
  };
  P.isLessThan = P.lt = function(y, b) {
    return compare(this, new BigNumber2(y, b)) < 0;
  };
  P.isLessThanOrEqualTo = P.lte = function(y, b) {
    return (b = compare(this, new BigNumber2(y, b))) === -1 || b === 0;
  };
  P.isNaN = function() {
    return !this.s;
  };
  P.isNegative = function() {
    return this.s < 0;
  };
  P.isPositive = function() {
    return this.s > 0;
  };
  P.isZero = function() {
    return !!this.c && this.c[0] == 0;
  };
  P.minus = function(y, b) {
    var i, j, t, xLTy, x = this, a = x.s;
    y = new BigNumber2(y, b);
    b = y.s;
    if (!a || !b) return new BigNumber2(NaN);
    if (a != b) {
      y.s = -b;
      return x.plus(y);
    }
    var xe = x.e / LOG_BASE, ye = y.e / LOG_BASE, xc = x.c, yc = y.c;
    if (!xe || !ye) {
      if (!xc || !yc) return xc ? (y.s = -b, y) : new BigNumber2(yc ? x : NaN);
      if (!xc[0] || !yc[0]) {
        return yc[0] ? (y.s = -b, y) : new BigNumber2(xc[0] ? x : (
          // IEEE 754 (2008) 6.3: n - n = -0 when rounding to -Infinity
          ROUNDING_MODE == 3 ? -0 : 0
        ));
      }
    }
    xe = bitFloor(xe);
    ye = bitFloor(ye);
    xc = xc.slice();
    if (a = xe - ye) {
      if (xLTy = a < 0) {
        a = -a;
        t = xc;
      } else {
        ye = xe;
        t = yc;
      }
      t.reverse();
      for (b = a; b--; t.push(0)) ;
      t.reverse();
    } else {
      j = (xLTy = (a = xc.length) < (b = yc.length)) ? a : b;
      for (a = b = 0; b < j; b++) {
        if (xc[b] != yc[b]) {
          xLTy = xc[b] < yc[b];
          break;
        }
      }
    }
    if (xLTy) {
      t = xc;
      xc = yc;
      yc = t;
      y.s = -y.s;
    }
    b = (j = yc.length) - (i = xc.length);
    if (b > 0) for (; b--; xc[i++] = 0) ;
    b = BASE - 1;
    for (; j > a; ) {
      if (xc[--j] < yc[j]) {
        for (i = j; i && !xc[--i]; xc[i] = b) ;
        --xc[i];
        xc[j] += BASE;
      }
      xc[j] -= yc[j];
    }
    for (; xc[0] == 0; xc.splice(0, 1), --ye) ;
    if (!xc[0]) {
      y.s = ROUNDING_MODE == 3 ? -1 : 1;
      y.c = [
        y.e = 0
      ];
      return y;
    }
    return normalise(y, xc, ye);
  };
  P.modulo = P.mod = function(y, b) {
    var q, s, x = this;
    y = new BigNumber2(y, b);
    if (!x.c || !y.s || y.c && !y.c[0]) {
      return new BigNumber2(NaN);
    } else if (!y.c || x.c && !x.c[0]) {
      return new BigNumber2(x);
    }
    if (MODULO_MODE == 9) {
      s = y.s;
      y.s = 1;
      q = div(x, y, 0, 3);
      y.s = s;
      q.s *= s;
    } else {
      q = div(x, y, 0, MODULO_MODE);
    }
    y = x.minus(q.times(y));
    if (!y.c[0] && MODULO_MODE == 1) y.s = x.s;
    return y;
  };
  P.multipliedBy = P.times = function(y, b) {
    var c, e, i, j, k, m, xcL, xlo, xhi, ycL, ylo, yhi, zc, base, sqrtBase, x = this, xc = x.c, yc = (y = new BigNumber2(y, b)).c;
    if (!xc || !yc || !xc[0] || !yc[0]) {
      if (!x.s || !y.s || xc && !xc[0] && !yc || yc && !yc[0] && !xc) {
        y.c = y.e = y.s = null;
      } else {
        y.s *= x.s;
        if (!xc || !yc) {
          y.c = y.e = null;
        } else {
          y.c = [
            0
          ];
          y.e = 0;
        }
      }
      return y;
    }
    e = bitFloor(x.e / LOG_BASE) + bitFloor(y.e / LOG_BASE);
    y.s *= x.s;
    xcL = xc.length;
    ycL = yc.length;
    if (xcL < ycL) {
      zc = xc;
      xc = yc;
      yc = zc;
      i = xcL;
      xcL = ycL;
      ycL = i;
    }
    for (i = xcL + ycL, zc = []; i--; zc.push(0)) ;
    base = BASE;
    sqrtBase = SQRT_BASE;
    for (i = ycL; --i >= 0; ) {
      c = 0;
      ylo = yc[i] % sqrtBase;
      yhi = yc[i] / sqrtBase | 0;
      for (k = xcL, j = i + k; j > i; ) {
        xlo = xc[--k] % sqrtBase;
        xhi = xc[k] / sqrtBase | 0;
        m = yhi * xlo + xhi * ylo;
        xlo = ylo * xlo + m % sqrtBase * sqrtBase + zc[j] + c;
        c = (xlo / base | 0) + (m / sqrtBase | 0) + yhi * xhi;
        zc[j--] = xlo % base;
      }
      zc[j] = c;
    }
    if (c) {
      ++e;
    } else {
      zc.splice(0, 1);
    }
    return normalise(y, zc, e);
  };
  P.negated = function() {
    var x = new BigNumber2(this);
    x.s = -x.s || null;
    return x;
  };
  P.plus = function(y, b) {
    var t, x = this, a = x.s;
    y = new BigNumber2(y, b);
    b = y.s;
    if (!a || !b) return new BigNumber2(NaN);
    if (a != b) {
      y.s = -b;
      return x.minus(y);
    }
    var xe = x.e / LOG_BASE, ye = y.e / LOG_BASE, xc = x.c, yc = y.c;
    if (!xe || !ye) {
      if (!xc || !yc) return new BigNumber2(a / 0);
      if (!xc[0] || !yc[0]) return yc[0] ? y : new BigNumber2(xc[0] ? x : a * 0);
    }
    xe = bitFloor(xe);
    ye = bitFloor(ye);
    xc = xc.slice();
    if (a = xe - ye) {
      if (a > 0) {
        ye = xe;
        t = yc;
      } else {
        a = -a;
        t = xc;
      }
      t.reverse();
      for (; a--; t.push(0)) ;
      t.reverse();
    }
    a = xc.length;
    b = yc.length;
    if (a - b < 0) {
      t = yc;
      yc = xc;
      xc = t;
      b = a;
    }
    for (a = 0; b; ) {
      a = (xc[--b] = xc[b] + yc[b] + a) / BASE | 0;
      xc[b] = BASE === xc[b] ? 0 : xc[b] % BASE;
    }
    if (a) {
      xc = [
        a
      ].concat(xc);
      ++ye;
    }
    return normalise(y, xc, ye);
  };
  P.precision = P.sd = function(sd, rm) {
    var c, n, v, x = this;
    if (sd != null && sd !== !!sd) {
      intCheck(sd, 1, MAX);
      if (rm == null) rm = ROUNDING_MODE;
      else intCheck(rm, 0, 8);
      return round(new BigNumber2(x), sd, rm);
    }
    if (!(c = x.c)) return null;
    v = c.length - 1;
    n = v * LOG_BASE + 1;
    if (v = c[v]) {
      for (; v % 10 == 0; v /= 10, n--) ;
      for (v = c[0]; v >= 10; v /= 10, n++) ;
    }
    if (sd && x.e + 1 > n) n = x.e + 1;
    return n;
  };
  P.shiftedBy = function(k) {
    intCheck(k, -MAX_SAFE_INTEGER, MAX_SAFE_INTEGER);
    return this.times("1e" + k);
  };
  P.squareRoot = P.sqrt = function() {
    var m, n, r, rep, t, x = this, c = x.c, s = x.s, e = x.e, dp = DECIMAL_PLACES + 4, half = new BigNumber2("0.5");
    if (s !== 1 || !c || !c[0]) {
      return new BigNumber2(!s || s < 0 && (!c || c[0]) ? NaN : c ? x : 1 / 0);
    }
    s = Math.sqrt(+valueOf(x));
    if (s == 0 || s == 1 / 0) {
      n = coeffToString(c);
      if ((n.length + e) % 2 == 0) n += "0";
      s = Math.sqrt(+n);
      e = bitFloor((e + 1) / 2) - (e < 0 || e % 2);
      if (s == 1 / 0) {
        n = "5e" + e;
      } else {
        n = s.toExponential();
        n = n.slice(0, n.indexOf("e") + 1) + e;
      }
      r = new BigNumber2(n);
    } else {
      r = new BigNumber2(s + "");
    }
    if (r.c[0]) {
      e = r.e;
      s = e + dp;
      if (s < 3) s = 0;
      for (; ; ) {
        t = r;
        r = half.times(t.plus(div(x, t, dp, 1)));
        if (coeffToString(t.c).slice(0, s) === (n = coeffToString(r.c)).slice(0, s)) {
          if (r.e < e) --s;
          n = n.slice(s - 3, s + 1);
          if (n == "9999" || !rep && n == "4999") {
            if (!rep) {
              round(t, t.e + DECIMAL_PLACES + 2, 0);
              if (t.times(t).eq(x)) {
                r = t;
                break;
              }
            }
            dp += 4;
            s += 4;
            rep = 1;
          } else {
            if (!+n || !+n.slice(1) && n.charAt(0) == "5") {
              round(r, r.e + DECIMAL_PLACES + 2, 1);
              m = !r.times(r).eq(x);
            }
            break;
          }
        }
      }
    }
    return round(r, r.e + DECIMAL_PLACES + 1, ROUNDING_MODE, m);
  };
  P.toExponential = function(dp, rm) {
    if (dp != null) {
      intCheck(dp, 0, MAX);
      dp++;
    }
    return format(this, dp, rm, 1);
  };
  P.toFixed = function(dp, rm) {
    if (dp != null) {
      intCheck(dp, 0, MAX);
      dp = dp + this.e + 1;
    }
    return format(this, dp, rm);
  };
  P.toFormat = function(dp, rm, format2) {
    var str2, x = this;
    if (format2 == null) {
      if (dp != null && rm && typeof rm == "object") {
        format2 = rm;
        rm = null;
      } else if (dp && typeof dp == "object") {
        format2 = dp;
        dp = rm = null;
      } else {
        format2 = FORMAT;
      }
    } else if (typeof format2 != "object") {
      throw Error(bignumberError + "Argument not an object: " + format2);
    }
    str2 = x.toFixed(dp, rm);
    if (x.c) {
      var i, arr = str2.split("."), g1 = +format2.groupSize, g2 = +format2.secondaryGroupSize, groupSeparator = format2.groupSeparator || "", intPart = arr[0], fractionPart = arr[1], isNeg = x.s < 0, intDigits = isNeg ? intPart.slice(1) : intPart, len = intDigits.length;
      if (g2) {
        i = g1;
        g1 = g2;
        g2 = i;
        len -= i;
      }
      if (g1 > 0 && len > 0) {
        i = len % g1 || g1;
        intPart = intDigits.substr(0, i);
        for (; i < len; i += g1) intPart += groupSeparator + intDigits.substr(i, g1);
        if (g2 > 0) intPart += groupSeparator + intDigits.slice(i);
        if (isNeg) intPart = "-" + intPart;
      }
      str2 = fractionPart ? intPart + (format2.decimalSeparator || "") + ((g2 = +format2.fractionGroupSize) ? fractionPart.replace(new RegExp("\\d{" + g2 + "}\\B", "g"), "$&" + (format2.fractionGroupSeparator || "")) : fractionPart) : intPart;
    }
    return (format2.prefix || "") + str2 + (format2.suffix || "");
  };
  P.toFraction = function(md) {
    var d, d0, d1, d2, e, exp, n, n0, n1, q, r, s, x = this, xc = x.c;
    if (md != null) {
      n = new BigNumber2(md);
      if (!n.isInteger() && (n.c || n.s !== 1) || n.lt(ONE)) {
        throw Error(bignumberError + "Argument " + (n.isInteger() ? "out of range: " : "not an integer: ") + valueOf(n));
      }
    }
    if (!xc) return new BigNumber2(x);
    d = new BigNumber2(ONE);
    n1 = d0 = new BigNumber2(ONE);
    d1 = n0 = new BigNumber2(ONE);
    s = coeffToString(xc);
    e = d.e = s.length - x.e - 1;
    d.c[0] = POWS_TEN[(exp = e % LOG_BASE) < 0 ? LOG_BASE + exp : exp];
    md = !md || n.comparedTo(d) > 0 ? e > 0 ? d : n1 : n;
    exp = MAX_EXP;
    MAX_EXP = 1 / 0;
    n = new BigNumber2(s);
    n0.c[0] = 0;
    for (; ; ) {
      q = div(n, d, 0, 1);
      d2 = d0.plus(q.times(d1));
      if (d2.comparedTo(md) == 1) break;
      d0 = d1;
      d1 = d2;
      n1 = n0.plus(q.times(d2 = n1));
      n0 = d2;
      d = n.minus(q.times(d2 = d));
      n = d2;
    }
    d2 = div(md.minus(d0), d1, 0, 1);
    n0 = n0.plus(d2.times(n1));
    d0 = d0.plus(d2.times(d1));
    n0.s = n1.s = x.s;
    e = e * 2;
    r = div(n1, d1, e, ROUNDING_MODE).minus(x).abs().comparedTo(div(n0, d0, e, ROUNDING_MODE).minus(x).abs()) < 1 ? [
      n1,
      d1
    ] : [
      n0,
      d0
    ];
    MAX_EXP = exp;
    return r;
  };
  P.toNumber = function() {
    return +valueOf(this);
  };
  P.toObject = function() {
    var x = this;
    return {
      c: x.c ? x.c.slice() : null,
      e: x.e,
      s: x.s
    };
  };
  P.toPrecision = function(sd, rm) {
    if (sd != null) intCheck(sd, 1, MAX);
    return format(this, sd, rm, 2);
  };
  P.toString = function(b) {
    var str2, n = this, s = n.s, e = n.e;
    if (e === null) {
      if (s) {
        str2 = "Infinity";
        if (s < 0) str2 = "-" + str2;
      } else {
        str2 = "NaN";
      }
    } else {
      if (b == null) {
        str2 = e <= TO_EXP_NEG || e >= TO_EXP_POS ? toExponential(coeffToString(n.c), e) : toFixedPoint(coeffToString(n.c), e, "0");
      } else {
        intCheck(b, 2, ALPHABET.length, "Base");
        str2 = convertBase(toFixedPoint(coeffToString(n.c), e, "0"), 10, b, s, true);
      }
      if (s < 0 && n.c[0]) str2 = "-" + str2;
    }
    return str2;
  };
  P.valueOf = P.toJSON = function() {
    return valueOf(this);
  };
  P._isBigNumber = true;
  if (configObject != null) BigNumber2.set(configObject);
  return BigNumber2;
}
function bitFloor(n) {
  var i = n | 0;
  return n > 0 || n === i ? i : i - 1;
}
function coeffToString(a) {
  var s, z, i = 1, j = a.length, r = a[0] + "";
  for (; i < j; ) {
    s = a[i++] + "";
    z = LOG_BASE - s.length;
    for (; z--; s = "0" + s) ;
    r += s;
  }
  for (j = r.length; r.charCodeAt(--j) === 48; ) ;
  return r.slice(0, j + 1 || 1);
}
function compare(x, y) {
  var a, b, xc = x.c, yc = y.c, i = x.s, j = y.s, k = x.e, l = y.e;
  if (!i || !j) return null;
  a = xc && !xc[0];
  b = yc && !yc[0];
  if (a || b) return a ? b ? 0 : -j : i;
  if (i != j) return i;
  a = i < 0;
  b = k == l;
  if (!xc || !yc) return b ? 0 : !xc ^ a ? 1 : -1;
  if (!b) return k > l ^ a ? 1 : -1;
  j = (k = xc.length) < (l = yc.length) ? k : l;
  for (i = 0; i < j; i++) if (xc[i] != yc[i]) return xc[i] > yc[i] ^ a ? 1 : -1;
  return k == l ? 0 : k > l ^ a ? 1 : -1;
}
function intCheck(n, min, max, name) {
  if (n < min || n > max || n !== mathfloor(n)) {
    throw Error(bignumberError + (name || "Argument") + (typeof n == "number" ? n < min || n > max ? " out of range: " : " not an integer: " : " not a primitive number: ") + String(n));
  }
}
function isOdd(n) {
  var k = n.c.length - 1;
  return bitFloor(n.e / LOG_BASE) == k && n.c[k] % 2 != 0;
}
function toExponential(str2, e) {
  return (str2.length > 1 ? str2.charAt(0) + "." + str2.slice(1) : str2) + (e < 0 ? "e" : "e+") + e;
}
function toFixedPoint(str2, e, z) {
  var len, zs;
  if (e < 0) {
    for (zs = z + "."; ++e; zs += z) ;
    str2 = zs + str2;
  } else {
    len = str2.length;
    if (++e > len) {
      for (zs = z, e -= len; --e; zs += z) ;
      str2 += zs;
    } else if (e < len) {
      str2 = str2.slice(0, e) + "." + str2.slice(e);
    }
  }
  return str2;
}
var bignumber_default = BigNumber;

// src/lib/config.ts
bignumber_default.config({
  DECIMAL_PLACES: 20,
  ROUNDING_MODE: bignumber_default.ROUND_HALF_UP
});
var DECIMALS = {
  /** Fiat currency display: $1,234.56 */
  fiat: 2,
  /** Crypto quantity display: 0.00123456 */
  cryptoAmount: 8,
  /** Stock quantity display: 150.00 */
  stockAmount: 2,
  /** Fiat quantity display: 1,500 */
  fiatAmount: 0,
  /** Stablecoin quantity display (economically cash): up to 1,013.39 */
  stablecoinAmount: 2,
  /**
   * Percentage display: 12.34%. One precision per figure type, app-wide:
   * a **return %** (unrealized, realized, daily, MWR cumulative) is always
   * 2 dp — never 1 dp on one surface and 2 dp on the next.
   */
  percentage: 2,
  /**
   * Percentage display for a **rate or a gap**: %/yr (annualized XIRR) and
   * "pts" (you − index) are 1 dp — they are coarser readings than a return.
   */
  percentageRate: 1,
  /** Price display for crypto in USD: $84,500.12 */
  priceUsd: 2,
  /** Price display for crypto in TRY: ₺1,234,567.89 */
  priceTry: 2,
  /** Exchange rate display: 44.4949 */
  exchangeRate: 4,
  /** P&L display: +$1,234.56 */
  pnl: 2,
  /**
   * Scale the retirement projection carries its running value at — not a
   * display figure: it bounds the recurrence's internal precision (see
   * `projectGrowth` in `src/lib/retirement/projection.ts`).
   */
  projection: 10
};
var AMOUNT_DECIMALS = {
  fiat: DECIMALS.fiatAmount,
  crypto: DECIMALS.cryptoAmount,
  gold: DECIMALS.stockAmount,
  fund: DECIMALS.stockAmount,
  stock_bist: DECIMALS.stockAmount,
  stock_us: DECIMALS.stockAmount
};
var CURRENCY_CONFIG = {
  USD: {
    symbol: "$",
    locale: "en-US",
    decimals: DECIMALS.fiat
  },
  TRY: {
    symbol: "\u20BA",
    locale: "tr-TR",
    decimals: DECIMALS.fiat
  },
  EUR: {
    symbol: "\u20AC",
    locale: "de-DE",
    decimals: DECIMALS.fiat
  }
};
function bn(value) {
  if (value === null || value === void 0 || value === "") {
    return new bignumber_default(0);
  }
  const result = new bignumber_default(value);
  return result.isNaN() ? new bignumber_default(0) : result;
}
var BN_ZERO = new bignumber_default(0);
var BN_HUNDRED = new bignumber_default(100);
var HOME_TIMEZONE = "Europe/Istanbul";
var homeDayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: HOME_TIMEZONE
});
function homeDayIso(date = /* @__PURE__ */ new Date()) {
  return homeDayFormat.format(date);
}

// src/lib/pnl/currency.ts
function getExchangeRateForDate(date, rates) {
  if (rates.length === 0) return null;
  const target = date.slice(0, 10);
  let lo = 0;
  let hi = rates.length - 1;
  let result = null;
  while (lo <= hi) {
    const mid = lo + hi >>> 1;
    const midDate = rates[mid].date.slice(0, 10);
    if (midDate <= target) {
      result = rates[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return result ?? rates[0];
}
function normalizeToUsd(amount, currency, date, rates) {
  const upper = currency.toUpperCase();
  const bnAmount = bn(amount);
  if (upper === "USD") return bnAmount;
  const rate = getExchangeRateForDate(date, rates);
  if (!rate) {
    console.warn(`[normalizeToUsd] No exchange rate found for ${upper} on ${date.slice(0, 10)} \u2014 falling back to amount as-is. Backfill via fetch-historical-rate.`);
    return bnAmount;
  }
  if (upper === "TRY") {
    const usdTry = bn(rate.usd_try ?? 1);
    return usdTry.isZero() ? bnAmount : bnAmount.div(usdTry);
  }
  if (upper === "EUR") {
    const eurUsd = bn(rate.eur_usd ?? 0);
    if (eurUsd.gt(0)) return bnAmount.times(eurUsd);
    const eurTry = bn(rate.eur_try ?? 1);
    const usdTry = bn(rate.usd_try ?? 1);
    return usdTry.isZero() ? bnAmount : bnAmount.times(eurTry).div(usdTry);
  }
  return bnAmount;
}
function unitPriceToUsd(unitPrice, currency, date, rates) {
  return normalizeToUsd(unitPrice, currency, date, rates);
}

// src/lib/pnl/fifo.ts
function isInKindIncomeTx(tx) {
  return (tx.type === "interest" || tx.type === "dividend") && tx.related_asset_id == null;
}
function computeFIFOLots(transactions, rates, opts = {}) {
  const fiat = opts.fiat === true;
  const lots = [];
  const realized = [];
  let owedUnits = BN_ZERO;
  let owedCostUsd = BN_ZERO;
  function consume(amount, marketUnitPriceUsd, nativeCurrency) {
    let remaining = amount;
    let costBasisUsd = BN_ZERO;
    let costBasisNative = BN_ZERO;
    let nativeConsistent = true;
    const consumedLots = [];
    while (remaining.gt(0) && lots.length > 0) {
      const oldest = lots[0];
      const consumed = bignumber_default.min(oldest.amount, remaining);
      const costBasis = consumed.times(oldest.unitPriceUsd);
      consumedLots.push({
        lotTransactionId: oldest.transactionId,
        amount: consumed,
        costBasisUsd: costBasis
      });
      costBasisUsd = costBasisUsd.plus(costBasis);
      costBasisNative = costBasisNative.plus(consumed.times(oldest.unitPriceOriginal));
      if (nativeCurrency !== void 0 && oldest.priceCurrency !== nativeCurrency) {
        nativeConsistent = false;
      }
      oldest.amount = oldest.amount.minus(consumed);
      remaining = remaining.minus(consumed);
      if (oldest.amount.lte(0)) {
        lots.shift();
      }
    }
    if (fiat && remaining.gt(0)) {
      owedUnits = owedUnits.plus(remaining);
      owedCostUsd = owedCostUsd.plus(remaining.times(marketUnitPriceUsd));
      costBasisUsd = costBasisUsd.plus(remaining.times(marketUnitPriceUsd));
      nativeConsistent = false;
    }
    return {
      costBasisUsd,
      costBasisNative,
      consumedLots,
      nativeConsistent
    };
  }
  for (const tx of transactions) {
    const priceUsd = unitPriceToUsd(tx.unit_price, tx.price_currency, tx.date, rates);
    switch (tx.type) {
      case "buy":
      case "transfer_in":
      case "dividend":
      case "interest":
      // A cash_credit reaches FIFO on a stablecoin settlement holding (leg
      // carries unit_price = 1 USD, so the lot books at the peg) and, in fiat
      // mode, on the currency holding a sale's proceeds land on.
      // falls through
      case "cash_credit": {
        const baseAmount = bn(tx.amount);
        const lotCostUsd = baseAmount.times(priceUsd);
        const feeUsd = tx.fee ? normalizeToUsd(tx.fee, tx.fee_currency ?? tx.price_currency, tx.date, rates) : BN_ZERO;
        const adjustedUnitPriceUsd = baseAmount.gt(0) ? lotCostUsd.plus(feeUsd).div(baseAmount) : priceUsd;
        let pushAmount = baseAmount;
        if (fiat && owedUnits.gt(0) && baseAmount.gt(0)) {
          const repay = bignumber_default.min(baseAmount, owedUnits);
          const avgOwedUsd = owedCostUsd.div(owedUnits);
          const borrowedAtUsd = repay.times(avgOwedUsd);
          const repaidAtUsd = repay.times(adjustedUnitPriceUsd);
          owedUnits = owedUnits.minus(repay);
          owedCostUsd = owedCostUsd.minus(borrowedAtUsd);
          pushAmount = baseAmount.minus(repay);
          const gap = borrowedAtUsd.minus(repaidAtUsd);
          if (!gap.isZero()) {
            realized.push({
              transactionId: tx.id,
              date: tx.date,
              amount: repay,
              proceedsUsd: borrowedAtUsd,
              costBasisUsd: repaidAtUsd,
              realizedPnlUsd: gap,
              lots: []
            });
          }
        }
        if (pushAmount.gt(0)) {
          lots.push({
            transactionId: tx.id,
            date: tx.date,
            amount: pushAmount,
            unitPriceOriginal: bn(tx.unit_price),
            priceCurrency: tx.price_currency,
            unitPriceUsd: adjustedUnitPriceUsd,
            inKindIncome: isInKindIncomeTx(tx)
          });
        }
        break;
      }
      case "sell": {
        const sellPriceUsd = priceUsd;
        const { costBasisUsd, costBasisNative, consumedLots, nativeConsistent } = consume(bn(tx.amount), sellPriceUsd, tx.price_currency);
        const totalProceeds = bn(tx.amount).times(sellPriceUsd);
        const sellFeeUsd = tx.fee ? normalizeToUsd(tx.fee, tx.fee_currency ?? tx.price_currency, tx.date, rates) : BN_ZERO;
        const netProceedsUsd = totalProceeds.minus(sellFeeUsd);
        const feeCurrency = tx.fee_currency ?? tx.price_currency;
        const feeSameCurrency = !tx.fee || feeCurrency === tx.price_currency;
        const nativeValid = nativeConsistent && feeSameCurrency;
        const proceedsNative = bn(tx.amount).times(bn(tx.unit_price));
        const feeNative = tx.fee ? bn(tx.fee) : BN_ZERO;
        const realizedPnlNative = proceedsNative.minus(feeNative).minus(costBasisNative);
        realized.push({
          transactionId: tx.id,
          date: tx.date,
          amount: bn(tx.amount),
          proceedsUsd: netProceedsUsd,
          costBasisUsd,
          realizedPnlUsd: netProceedsUsd.minus(costBasisUsd),
          nativePnl: nativeValid ? realizedPnlNative : void 0,
          nativeCurrency: nativeValid ? tx.price_currency : void 0,
          lots: consumedLots
        });
        break;
      }
      case "transfer_out":
      // A cash_debit on a stablecoin settlement holding disposes at the $1
      // peg with ~$1 lots underneath — realized P&L on a stablecoin spend is
      // zero by convention (see docs/prior-art/stablecoin-settled-trades.md),
      // so it consumes lots exactly like a transfer_out.
      // falls through
      case "cash_debit": {
        if (!fiat) {
          consume(bn(tx.amount), priceUsd);
          break;
        }
        const marketUsd = bn(tx.amount).times(priceUsd);
        const { costBasisUsd, consumedLots } = consume(bn(tx.amount), priceUsd);
        realized.push({
          transactionId: tx.id,
          date: tx.date,
          amount: bn(tx.amount),
          proceedsUsd: marketUsd,
          costBasisUsd,
          realizedPnlUsd: marketUsd.minus(costBasisUsd),
          lots: consumedLots
        });
        break;
      }
      case "tax": {
        if (!fiat) break;
        const { costBasisUsd, consumedLots } = consume(bn(tx.amount), priceUsd);
        realized.push({
          transactionId: tx.id,
          date: tx.date,
          amount: bn(tx.amount),
          proceedsUsd: BN_ZERO,
          costBasisUsd,
          realizedPnlUsd: costBasisUsd.negated(),
          lots: consumedLots
        });
        break;
      }
      case "fee": {
        if (fiat) {
          const feeUsd = tx.fee ? normalizeToUsd(tx.fee, tx.fee_currency ?? tx.price_currency, tx.date, rates) : BN_ZERO;
          const chargeUsd = feeUsd.isZero() ? normalizeToUsd(tx.total_cost ?? 0, tx.price_currency, tx.date, rates) : feeUsd;
          realized.push({
            transactionId: tx.id,
            date: tx.date,
            amount: bn(tx.amount),
            proceedsUsd: BN_ZERO,
            costBasisUsd: BN_ZERO,
            realizedPnlUsd: chargeUsd.negated(),
            lots: []
          });
          break;
        }
        const feeCostUsd = bn(tx.amount).times(priceUsd);
        const { costBasisUsd, consumedLots } = consume(bn(tx.amount), priceUsd);
        realized.push({
          transactionId: tx.id,
          date: tx.date,
          amount: bn(tx.amount),
          proceedsUsd: BN_ZERO,
          costBasisUsd,
          realizedPnlUsd: feeCostUsd.negated(),
          lots: consumedLots
        });
        break;
      }
    }
  }
  return {
    lots,
    realized,
    fiatOwedCostUsd: fiat ? owedCostUsd : void 0
  };
}

// src/lib/pnl/realized.ts
function buildRealizedByTx(transactions, rates, currencyAssetIds) {
  const groups = /* @__PURE__ */ new Map();
  for (const tx of transactions) {
    const key = `${tx.asset_id}|${tx.platform_id}`;
    const group = groups.get(key);
    if (group) group.push(tx);
    else groups.set(key, [
      tx
    ]);
  }
  const byTx = /* @__PURE__ */ new Map();
  for (const group of groups.values()) {
    const fiat = currencyAssetIds?.has(group[0].asset_id) ?? false;
    const { realized } = computeFIFOLots(group, rates, {
      fiat
    });
    for (const entry of realized) {
      byTx.set(entry.transactionId, entry);
    }
  }
  return byTx;
}

// src/lib/pnl/unrealized.ts
function computeUnrealizedPnL(lots, currentPriceUsd, balance) {
  const costBasisUsd = lots.reduce((sum, lot) => sum.plus(lot.amount.times(lot.unitPriceUsd)), BN_ZERO);
  const currentValueUsd = bn(balance).times(bn(currentPriceUsd));
  const unrealizedPnlUsd = currentValueUsd.minus(costBasisUsd);
  const unrealizedPnlPct = costBasisUsd.isZero() ? BN_ZERO : unrealizedPnlUsd.div(costBasisUsd).times(BN_HUNDRED);
  return {
    costBasisUsd,
    currentValueUsd,
    unrealizedPnlUsd,
    unrealizedPnlPct
  };
}

// src/lib/pnl/income.ts
function computeIncomeUsd(transactions, rates) {
  let sum = BN_ZERO;
  for (const tx of transactions) {
    if (tx.type !== "dividend" && tx.type !== "interest") continue;
    sum = sum.plus(normalizeToUsd(tx.total_cost ?? 0, tx.price_currency, tx.date, rates));
  }
  return sum;
}

// src/lib/pnl/heldIncome.ts
function computeHeldIncome(lots, opts) {
  let usd = BN_ZERO;
  let native = BN_ZERO;
  for (const lot of lots) {
    if (!lot.inKindIncome) continue;
    usd = usd.plus(lot.amount.times(lot.unitPriceUsd));
    native = native.plus(opts.fiat ? lot.amount : lot.amount.times(lot.unitPriceOriginal));
  }
  return {
    usd,
    native: opts.hasNativeCost ? native : null
  };
}

// src/lib/xirr.ts
var MS_PER_DAY = 24 * 60 * 60 * 1e3;
var DAYS_PER_YEAR = 365.25;
var DAYS_PER_MONTH = DAYS_PER_YEAR / 12;
var EXTREME_TERMINAL_MULTIPLE = 1e4;
var LOG_EXTREME_MULTIPLE = Math.log(EXTREME_TERMINAL_MULTIPLE);

// src/lib/performance.ts
function sortSnapshotsAsc(snapshots) {
  return [
    ...snapshots
  ].sort((a, b) => a.snapshot_date < b.snapshot_date ? -1 : a.snapshot_date > b.snapshot_date ? 1 : 0);
}
function applyTxToInvested(tx, rates, cum) {
  const totalUsd = normalizeToUsd(tx.total_cost ?? 0, tx.price_currency, tx.date, rates);
  const feeUsd = tx.fee ? normalizeToUsd(tx.fee, tx.fee_currency ?? tx.price_currency, tx.date, rates) : bn(0);
  switch (tx.type) {
    case "buy":
      return cum.plus(totalUsd).plus(feeUsd);
    case "sell":
      return cum.minus(totalUsd).plus(feeUsd);
    case "transfer_in":
      return cum.plus(totalUsd);
    case "transfer_out":
      return cum.minus(totalUsd);
    case "dividend":
    case "interest":
      return cum;
    case "fee":
      return cum.plus(feeUsd.isZero() ? totalUsd : feeUsd);
    case "tax":
      return cum;
    case "cash_credit":
      return cum.plus(totalUsd);
    case "cash_debit":
      return cum.minus(totalUsd);
    default:
      return cum;
  }
}
function computePnLTimeSeries(snapshots, transactions, rates) {
  if (snapshots.length === 0) return [];
  const snaps = sortSnapshotsAsc(snapshots);
  const txs = [
    ...transactions
  ].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const series = [];
  let cumInvested = bn(0);
  let txIdx = 0;
  for (const snap of snaps) {
    const cutoff = snap.snapshot_date;
    while (txIdx < txs.length && txs[txIdx].date.slice(0, 10) <= cutoff) {
      cumInvested = applyTxToInvested(txs[txIdx], rates, cumInvested);
      txIdx++;
    }
    const totalUsd = bn(snap.total_usd ?? 0);
    const pnl = totalUsd.minus(cumInvested);
    series.push({
      date: snap.snapshot_date,
      totalUsd: totalUsd.toNumber(),
      investedUsd: cumInvested.toNumber(),
      pnlUsd: pnl.toNumber()
    });
  }
  return series;
}
function computeCurrentInvestedUsd(transactions, rates) {
  let cum = bn(0);
  for (const tx of transactions) {
    cum = applyTxToInvested(tx, rates, cum);
  }
  return cum.toNumber();
}

// src/lib/priceId.ts
function priceKey(asset) {
  return asset.price_id ?? asset.ticker;
}

// src/lib/pnl/portfolio.ts
function groupByAssetPlatform(transactions) {
  const groups = {};
  for (const tx of transactions) {
    const key = `${tx.asset_id}|${tx.platform_id}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(tx);
  }
  return groups;
}
var EMPTY_PNL = {
  assetPnLs: [],
  holdingPnLs: [],
  totalCostBasisUsd: BN_ZERO,
  totalCurrentValueUsd: BN_ZERO,
  totalUnrealizedPnlUsd: BN_ZERO,
  totalTaxAccrualUsd: BN_ZERO,
  totalRealizedPnlUsd: BN_ZERO,
  totalIncomeUsd: BN_ZERO,
  totalInvestedUsd: BN_ZERO
};
function computePortfolioPnL(input) {
  const { holdings, prices, transactions, rates, snapshots } = input;
  const currencyAssetIds = new Set(input.currencyAssetIds ?? []);
  for (const h of holdings) {
    if (h.assets.is_currency) currencyAssetIds.add(h.asset_id);
  }
  if (holdings.length === 0) {
    const totalRealizedPnlUsd2 = sumRealized(transactions, rates, currencyAssetIds);
    const totalIncomeUsd2 = computeIncomeUsd(transactions, rates);
    const totalInvestedUsd2 = bn(computeCurrentInvestedUsd(transactions, rates));
    return {
      ...EMPTY_PNL,
      totalRealizedPnlUsd: totalRealizedPnlUsd2,
      totalIncomeUsd: totalIncomeUsd2,
      totalInvestedUsd: totalInvestedUsd2
    };
  }
  const latest = snapshots[snapshots.length - 1];
  const snapshotPriceByTickerPlatform = /* @__PURE__ */ new Map();
  if (latest?.breakdown?.by_asset) {
    for (const entry of latest.breakdown.by_asset) {
      snapshotPriceByTickerPlatform.set(`${entry.ticker}|${entry.platform}`, entry.price_usd);
    }
  }
  const grouped = groupByAssetPlatform(transactions);
  const holdingPnLs = [];
  for (const h of holdings) {
    const ticker = h.assets.ticker;
    const category = h.assets.category;
    const platformName = h.platforms.name;
    const cacheKey = priceKey(h.assets);
    const livePrice = prices[cacheKey]?.price_usd ?? 0;
    const key = `${h.asset_id}|${h.platform_id}`;
    const snapshotKey = `${ticker}|${platformName}`;
    const snapshotPriceUsd = snapshotPriceByTickerPlatform.get(snapshotKey) ?? livePrice;
    const liveBalanceBn = bn(h.balance);
    if (h.assets.is_currency) {
      const { lots: lots2, realized: realized2, fiatOwedCostUsd } = computeFIFOLots(grouped[key] ?? [], rates, {
        fiat: true
      });
      const currentValueUsd = liveBalanceBn.times(bn(snapshotPriceUsd));
      const fiatCostBasisUsd = lots2.reduce((sum, lot) => sum.plus(lot.amount.times(lot.unitPriceUsd)), BN_ZERO).minus(fiatOwedCostUsd ?? BN_ZERO);
      const fiatRealizedUsd = realized2.reduce((sum, r) => sum.plus(r.realizedPnlUsd), BN_ZERO);
      const fiatHeldIncome = computeHeldIncome(lots2, {
        hasNativeCost: true,
        fiat: true
      });
      holdingPnLs.push({
        assetId: h.asset_id,
        platformId: h.platform_id,
        platformName,
        ticker,
        category,
        costBasisUsd: fiatCostBasisUsd,
        costBasisNative: liveBalanceBn,
        nativeCurrency: ticker,
        currentValueUsd,
        unrealizedPnlUsd: currentValueUsd.minus(fiatCostBasisUsd),
        realizedPnlUsd: fiatRealizedUsd,
        taxAccrualUsd: BN_ZERO,
        heldIncomeUsd: fiatHeldIncome.usd,
        heldIncomeNative: fiatHeldIncome.native
      });
      continue;
    }
    const holdingTxs = grouped[key] ?? [];
    const { lots, realized } = computeFIFOLots(holdingTxs, rates);
    const unrealized = computeUnrealizedPnL(lots, snapshotPriceUsd, h.balance);
    const nativeCurrency = lots[0]?.priceCurrency ?? null;
    const nativeConsistent = lots.length > 0 && lots.every((l) => l.priceCurrency === nativeCurrency);
    const costBasisNative = nativeConsistent ? lots.reduce((sum, lot) => sum.plus(lot.amount.times(lot.unitPriceOriginal)), BN_ZERO) : null;
    const totalRealized = realized.reduce((sum, r) => sum.plus(r.realizedPnlUsd), BN_ZERO);
    const taxRate = h.assets.at_source_tax_rate;
    let taxAccrualUsd = BN_ZERO;
    if (taxRate != null && taxRate > 0 && nativeConsistent && nativeCurrency && costBasisNative !== null) {
      const pc = prices[cacheKey];
      const nativeUnitPrice = nativeCurrency === "TRY" ? bn(pc?.price_try ?? 0) : bn(pc?.price_usd ?? 0);
      const currentValueNative = liveBalanceBn.times(nativeUnitPrice);
      const unrealizedNativeGain = currentValueNative.minus(costBasisNative);
      const posUnrealized = unrealizedNativeGain.gt(0) ? unrealizedNativeGain : BN_ZERO;
      const realizedNativeGain = realized.reduce((s, rz) => rz.nativePnl && rz.nativeCurrency === nativeCurrency && rz.nativePnl.gt(0) ? s.plus(rz.nativePnl) : s, BN_ZERO);
      const taxNative = posUnrealized.plus(realizedNativeGain).times(bn(taxRate));
      if (nativeCurrency === "TRY") {
        const usdPrice = bn(pc?.price_usd ?? 0);
        const tryPrice = bn(pc?.price_try ?? 0);
        taxAccrualUsd = tryPrice.isZero() ? BN_ZERO : taxNative.times(usdPrice).div(tryPrice);
      } else {
        taxAccrualUsd = taxNative;
      }
    }
    const heldIncome = computeHeldIncome(lots, {
      hasNativeCost: costBasisNative !== null,
      fiat: false
    });
    holdingPnLs.push({
      assetId: h.asset_id,
      platformId: h.platform_id,
      platformName,
      ticker,
      category,
      costBasisUsd: unrealized.costBasisUsd,
      costBasisNative,
      nativeCurrency: nativeConsistent ? nativeCurrency : null,
      currentValueUsd: unrealized.currentValueUsd,
      unrealizedPnlUsd: unrealized.unrealizedPnlUsd,
      realizedPnlUsd: totalRealized,
      taxAccrualUsd,
      heldIncomeUsd: heldIncome.usd,
      heldIncomeNative: heldIncome.native
    });
  }
  const assetMap = /* @__PURE__ */ new Map();
  for (const hp of holdingPnLs) {
    const existing = assetMap.get(hp.assetId);
    if (existing) {
      existing.costBasisUsd = existing.costBasisUsd.plus(hp.costBasisUsd);
      existing.currentValueUsd = existing.currentValueUsd.plus(hp.currentValueUsd);
      existing.unrealizedPnlUsd = existing.unrealizedPnlUsd.plus(hp.unrealizedPnlUsd);
      existing.realizedPnlUsd = existing.realizedPnlUsd.plus(hp.realizedPnlUsd);
      existing.taxAccrualUsd = existing.taxAccrualUsd.plus(hp.taxAccrualUsd);
      existing.heldIncomeUsd = existing.heldIncomeUsd.plus(hp.heldIncomeUsd);
      if (existing.costBasisNative !== null && hp.costBasisNative !== null && existing.nativeCurrency === hp.nativeCurrency) {
        existing.costBasisNative = existing.costBasisNative.plus(hp.costBasisNative);
        existing.heldIncomeNative = existing.heldIncomeNative !== null && hp.heldIncomeNative !== null ? existing.heldIncomeNative.plus(hp.heldIncomeNative) : null;
      } else {
        existing.costBasisNative = null;
        existing.nativeCurrency = null;
        existing.heldIncomeNative = null;
      }
    } else {
      assetMap.set(hp.assetId, {
        ticker: hp.ticker,
        category: hp.category,
        costBasisUsd: hp.costBasisUsd,
        costBasisNative: hp.costBasisNative,
        nativeCurrency: hp.nativeCurrency,
        currentValueUsd: hp.currentValueUsd,
        unrealizedPnlUsd: hp.unrealizedPnlUsd,
        realizedPnlUsd: hp.realizedPnlUsd,
        taxAccrualUsd: hp.taxAccrualUsd,
        heldIncomeUsd: hp.heldIncomeUsd,
        heldIncomeNative: hp.heldIncomeNative
      });
    }
  }
  const assetPnLs = [];
  for (const [assetId, data] of assetMap) {
    const unrealizedPnlPct = data.costBasisUsd.isZero() ? BN_ZERO : data.unrealizedPnlUsd.div(data.costBasisUsd).times(100);
    assetPnLs.push({
      assetId,
      ticker: data.ticker,
      category: data.category,
      costBasisUsd: data.costBasisUsd,
      costBasisNative: data.costBasisNative,
      nativeCurrency: data.nativeCurrency,
      currentValueUsd: data.currentValueUsd,
      unrealizedPnlUsd: data.unrealizedPnlUsd,
      unrealizedPnlPct,
      realizedPnlUsd: data.realizedPnlUsd,
      taxAccrualUsd: data.taxAccrualUsd,
      heldIncomeUsd: data.heldIncomeUsd,
      heldIncomeNative: data.heldIncomeNative,
      lots: []
    });
  }
  const totalCostBasisUsd = assetPnLs.reduce((s, a) => s.plus(a.costBasisUsd), BN_ZERO);
  const totalCurrentValueUsd = assetPnLs.reduce((s, a) => s.plus(a.currentValueUsd), BN_ZERO);
  const totalUnrealizedPnlUsd = assetPnLs.reduce((s, a) => s.plus(a.unrealizedPnlUsd), BN_ZERO);
  const totalTaxAccrualUsd = assetPnLs.reduce((s, a) => s.plus(a.taxAccrualUsd), BN_ZERO);
  const totalRealizedPnlUsd = sumRealized(transactions, rates, currencyAssetIds);
  const totalIncomeUsd = computeIncomeUsd(transactions, rates);
  const totalInvestedUsd = bn(computeCurrentInvestedUsd(transactions, rates));
  return {
    assetPnLs,
    holdingPnLs,
    totalCostBasisUsd,
    totalCurrentValueUsd,
    totalUnrealizedPnlUsd,
    totalTaxAccrualUsd,
    totalRealizedPnlUsd,
    totalIncomeUsd,
    totalInvestedUsd
  };
}
function sumRealized(transactions, rates, currencyAssetIds) {
  let sum = BN_ZERO;
  for (const entry of buildRealizedByTx(transactions, rates, currencyAssetIds).values()) {
    sum = sum.plus(entry.realizedPnlUsd);
  }
  return sum;
}

// src/lib/pnl/totals.ts
function summarizePnLTotals(input) {
  return {
    totalPnlUsd: input.totalCurrentValueUsd.minus(input.totalInvestedUsd)
  };
}

// src/lib/constants/currencies.ts
var SUPPORTED_FIAT_CURRENCIES = [
  "USD",
  "TRY",
  "EUR"
];
var CURRENCY_SYMBOLS = {
  USD: CURRENCY_CONFIG.USD.symbol,
  TRY: CURRENCY_CONFIG.TRY.symbol,
  EUR: CURRENCY_CONFIG.EUR.symbol
};
function isFiatCurrency(code) {
  return SUPPORTED_FIAT_CURRENCIES.includes(code);
}
var DEFAULT_CURRENCY = "USD";

// src/lib/constants/assets.ts
var ASSET_CATEGORIES = [
  {
    value: "fiat",
    label: "Fiat"
  },
  {
    value: "crypto",
    label: "Crypto"
  },
  {
    value: "gold",
    label: "Gold"
  },
  {
    value: "fund",
    label: "Fund"
  },
  {
    value: "stock_us",
    label: "US Stock"
  },
  {
    value: "stock_bist",
    label: "BIST Stock"
  }
];
var CATEGORY_LABELS = Object.fromEntries(ASSET_CATEGORIES.map((c) => [
  c.value,
  c.label
]));
var PHYSICAL_GOLD_TICKER = "XAU_GRAM";
var STABLECOIN_TICKERS = /* @__PURE__ */ new Set([
  "USDT",
  "USDC"
]);
function isStablecoin(asset) {
  return asset.category === "crypto" && STABLECOIN_TICKERS.has(asset.ticker.toUpperCase());
}
var SETTLEMENT_STABLECOIN_TICKERS = /* @__PURE__ */ new Set([
  "USDT"
]);
function isSettlementStablecoin(asset) {
  return asset.category === "crypto" && SETTLEMENT_STABLECOIN_TICKERS.has(asset.ticker.toUpperCase());
}
function assetNativeCurrency(asset) {
  if (asset.category === "fiat" && isFiatCurrency(asset.ticker)) {
    return asset.ticker;
  }
  if (asset.category === "stock_bist") return "TRY";
  if (asset.category === "gold" && asset.ticker === PHYSICAL_GOLD_TICKER) {
    return "TRY";
  }
  if (asset.category === "fund") return "TRY";
  return "USD";
}

// src/lib/dashboard/allocation.ts
var FIAT_ALLOCATION_KEY = "fiat";
function isFiatAllocation(asset) {
  return asset.category === "fiat" || asset.category === "fund" || isStablecoin(asset);
}
function fiatCurrencyKey(asset) {
  if (isStablecoin(asset)) return asset.ticker.toUpperCase();
  return assetNativeCurrency(asset);
}
function deriveAllocationSlices(byAsset, assets, totalValueUsd) {
  const assetByTicker = /* @__PURE__ */ new Map();
  for (const a of assets) assetByTicker.set(a.ticker, a);
  const top = /* @__PURE__ */ new Map();
  const fiatChildren = /* @__PURE__ */ new Map();
  const add2 = (m, key, usd, tryVal) => {
    const cur = m.get(key) ?? {
      usd: 0,
      try: 0
    };
    cur.usd += usd;
    cur.try += tryVal;
    m.set(key, cur);
  };
  for (const e of byAsset) {
    const asset = assetByTicker.get(e.ticker);
    if (asset && isFiatAllocation(asset)) {
      add2(top, FIAT_ALLOCATION_KEY, e.value_usd, e.value_try);
      add2(fiatChildren, fiatCurrencyKey(asset), e.value_usd, e.value_try);
    } else {
      add2(top, asset ? asset.category : e.ticker, e.value_usd, e.value_try);
    }
  }
  const pct = (usd) => totalValueUsd > 0 ? usd / totalValueUsd * 100 : 0;
  const byUsdDesc = (a, b) => b.valueUsd - a.valueUsd;
  return [
    ...top.entries()
  ].map(([key, v]) => {
    const node = {
      key,
      valueUsd: v.usd,
      valueTry: v.try,
      percentage: pct(v.usd)
    };
    if (key === FIAT_ALLOCATION_KEY) {
      node.children = [
        ...fiatChildren.entries()
      ].map(([ck, cv]) => ({
        key: ck,
        valueUsd: cv.usd,
        valueTry: cv.try,
        percentage: pct(cv.usd)
      })).sort(byUsdDesc);
    }
    return node;
  }).sort(byUsdDesc);
}

// src/lib/mcp/portfolioSummary.ts
var money = (v) => Number(v.toFixed(2));
function latestUsdTry(rates) {
  let best = null;
  for (const r of rates) if (!best || r.date > best.date) best = r;
  return best ? Number(best.usd_try) : null;
}
function run(data) {
  return computePortfolioPnL({
    holdings: data.holdings,
    prices: data.prices,
    transactions: data.transactions,
    rates: data.rates,
    snapshots: sortSnapshotsAsc(data.snapshots),
    currencyAssetIds: new Set(data.assets.filter((a) => a.is_currency).map((a) => a.id))
  });
}
function listHoldings(data, opts = {}) {
  const pnl = run(data);
  const balanceByKey = new Map(data.holdings.map((h) => [
    `${h.asset_id}|${h.platform_id}`,
    h
  ]));
  return pnl.holdingPnLs.filter((h) => !opts.platformId || h.platformId === opts.platformId).map((h) => {
    const holding = balanceByKey.get(`${h.assetId}|${h.platformId}`);
    return {
      asset: h.ticker,
      name: holding?.assets.name ?? h.ticker,
      category: h.category,
      platform: opts.label?.(h.platformId) ?? h.platformName,
      quantity: holding ? bn(holding.balance).toFixed() : null,
      value_usd: money(h.currentValueUsd),
      cost_basis_usd: money(h.costBasisUsd),
      unrealized_pnl_usd: money(h.unrealizedPnlUsd)
    };
  }).sort((a, b) => b.value_usd - a.value_usd);
}
function portfolioSummary(data, period) {
  const pnl = run(data);
  const { totalPnlUsd } = summarizePnLTotals(pnl);
  const usdTry = latestUsdTry(data.rates);
  const snaps = sortSnapshotsAsc(data.snapshots);
  const latest = snaps[snaps.length - 1];
  const allocation = latest?.breakdown?.by_asset ? deriveAllocationSlices(latest.breakdown.by_asset, data.assets, Number(latest.total_usd ?? 0)).map((n) => ({
    group: n.key,
    value_usd: Number(n.valueUsd.toFixed(2)),
    pct: Number(n.percentage.toFixed(2))
  })) : [];
  return {
    as_of: homeDayIso(),
    total_value_usd: money(pnl.totalCurrentValueUsd),
    total_value_try: usdTry ? money(pnl.totalCurrentValueUsd.times(usdTry)) : null,
    usd_try: usdTry,
    net_invested_usd: money(pnl.totalInvestedUsd),
    total_pnl_usd: money(totalPnlUsd),
    unrealized_pnl_usd: money(pnl.totalUnrealizedPnlUsd),
    realized_pnl_usd: money(pnl.totalRealizedPnlUsd),
    income_usd: money(pnl.totalIncomeUsd),
    allocation,
    allocation_as_of: latest?.snapshot_date ?? null,
    period: period ? periodPnl(data, snaps, pnl.totalCurrentValueUsd.toNumber(), period) : void 0
  };
}
function periodPnl(data, snaps, liveValueUsd, { from, to }) {
  const today = homeDayIso();
  const end = !to || to >= today ? today : to;
  const start = [
    ...snaps
  ].reverse().find((s) => s.snapshot_date < from);
  if (!start) {
    return {
      from,
      to: end,
      pnl_usd: null,
      note: `No daily snapshot before ${from}`
    };
  }
  const endSnap = end === today ? {
    snapshot_date: today,
    total_usd: liveValueUsd
  } : [
    ...snaps
  ].reverse().find((s) => s.snapshot_date <= end);
  if (!endSnap) return {
    from,
    to: end,
    pnl_usd: null,
    note: `No daily snapshot on or before ${end}`
  };
  const [a, b] = computePnLTimeSeries([
    start,
    endSnap
  ], data.transactions, data.rates);
  return {
    from,
    to: end,
    start_value_usd: Number(a.totalUsd.toFixed(2)),
    end_value_usd: Number(b.totalUsd.toFixed(2)),
    net_deposits_usd: Number((b.investedUsd - a.investedUsd).toFixed(2)),
    pnl_usd: Number((b.pnlUsd - a.pnlUsd).toFixed(2))
  };
}

// src/lib/constants/transaction-types.ts
var TRANSACTION_TYPES = {
  BUY: "buy",
  SELL: "sell",
  TRANSFER_IN: "transfer_in",
  TRANSFER_OUT: "transfer_out",
  DIVIDEND: "dividend",
  INTEREST: "interest",
  FEE: "fee",
  TAX: "tax",
  CASH_CREDIT: "cash_credit",
  CASH_DEBIT: "cash_debit"
};
var ADD_TYPES = /* @__PURE__ */ new Set([
  TRANSACTION_TYPES.BUY,
  TRANSACTION_TYPES.TRANSFER_IN,
  TRANSACTION_TYPES.DIVIDEND,
  TRANSACTION_TYPES.INTEREST,
  TRANSACTION_TYPES.CASH_CREDIT
]);
var SUBTRACT_TYPES = /* @__PURE__ */ new Set([
  TRANSACTION_TYPES.SELL,
  TRANSACTION_TYPES.TRANSFER_OUT,
  TRANSACTION_TYPES.FEE,
  TRANSACTION_TYPES.TAX,
  TRANSACTION_TYPES.CASH_DEBIT
]);
var POSITIVE_TYPES = [
  TRANSACTION_TYPES.BUY,
  TRANSACTION_TYPES.TRANSFER_IN,
  TRANSACTION_TYPES.DIVIDEND,
  TRANSACTION_TYPES.INTEREST,
  TRANSACTION_TYPES.CASH_CREDIT
];
var BALANCE_LIMITED_TYPES = /* @__PURE__ */ new Set([
  TRANSACTION_TYPES.SELL,
  TRANSACTION_TYPES.TRANSFER_OUT,
  TRANSACTION_TYPES.FEE
]);
var CASH_LEG_TYPES = /* @__PURE__ */ new Set([
  TRANSACTION_TYPES.CASH_CREDIT,
  TRANSACTION_TYPES.CASH_DEBIT
]);
var TYPES_WITH_LINKED_CHILD = /* @__PURE__ */ new Set([
  TRANSACTION_TYPES.BUY,
  TRANSACTION_TYPES.SELL
]);
var TRANSFER_PAIR_DISPLAY = {
  label: "Transfer",
  color: "text-slate-700",
  bg: "bg-slate-100 border-slate-300"
};
var USER_PICKABLE_TYPES = [
  TRANSACTION_TYPES.BUY,
  TRANSACTION_TYPES.SELL,
  TRANSACTION_TYPES.TRANSFER_IN,
  TRANSACTION_TYPES.TRANSFER_OUT,
  TRANSACTION_TYPES.DIVIDEND,
  TRANSACTION_TYPES.INTEREST,
  TRANSACTION_TYPES.FEE,
  TRANSACTION_TYPES.TAX
];
var TRANSACTION_TYPE_DISPLAY = {
  buy: {
    label: "Buy",
    color: "text-green-700",
    bg: "bg-green-100 border-green-300"
  },
  sell: {
    label: "Sell",
    color: "text-red-700",
    bg: "bg-red-100 border-red-300"
  },
  transfer_in: {
    label: "Deposit",
    color: "text-blue-700",
    bg: "bg-blue-100 border-blue-300"
  },
  transfer_out: {
    label: "Withdrawal",
    color: "text-orange-700",
    bg: "bg-orange-100 border-orange-300"
  },
  dividend: {
    label: "Dividend",
    color: "text-purple-700",
    bg: "bg-purple-100 border-purple-300"
  },
  interest: {
    label: "Interest",
    color: "text-teal-700",
    bg: "bg-teal-100 border-teal-300"
  },
  fee: {
    label: "Fee",
    color: "text-gray-700",
    bg: "bg-gray-100 border-gray-300"
  },
  tax: {
    label: "Tax",
    color: "text-rose-700",
    bg: "bg-rose-100 border-rose-300"
  },
  cash_credit: {
    label: "Cash credit",
    color: "text-green-700",
    bg: "bg-green-100 border-green-300"
  },
  cash_debit: {
    label: "Cash debit",
    color: "text-red-700",
    bg: "bg-red-100 border-red-300"
  }
};
var TRANSFER_PAIR_FILTER_TYPE = "transfer_pair";
var FILTERABLE_TYPES = [
  TRANSACTION_TYPES.BUY,
  TRANSACTION_TYPES.SELL,
  TRANSACTION_TYPES.TRANSFER_IN,
  TRANSACTION_TYPES.TRANSFER_OUT,
  TRANSFER_PAIR_FILTER_TYPE,
  TRANSACTION_TYPES.DIVIDEND,
  TRANSACTION_TYPES.INTEREST,
  TRANSACTION_TYPES.FEE,
  TRANSACTION_TYPES.TAX
];
var FILTER_TYPE_DISPLAY = {
  ...TRANSACTION_TYPE_DISPLAY,
  [TRANSFER_PAIR_FILTER_TYPE]: TRANSFER_PAIR_DISPLAY
};

// src/lib/constants/owners.ts
var HANE_VIEW = "hane";
var HANE_LABEL = "Hane";
var OWNER_LABEL_SEPARATOR = " \xB7 ";
var MIN_OWNERS_FOR_VIEWS = 2;
var OWNER_SHORT_LABEL_MAX = 3;
var OWNERS_COPY = {
  cardTitle: "Owners",
  cardDescription: "The people whose accounts live in this login. Owners enable the owner view once there are two.",
  empty: "No owners yet.",
  add: "Add Owner",
  addTitle: "Add Owner",
  editTitle: "Edit Owner",
  fieldName: "Name",
  fieldNamePlaceholder: "Owner name",
  fieldShortLabel: "Short label",
  fieldShortLabelHint: `1-${OWNER_SHORT_LABEL_MAX} characters, shown next to platforms in ${HANE_LABEL} (e.g. "Exchange X \xB7 A").`,
  nameRequired: "Name is required",
  shortLabelInvalid: `Short label must be 1-${OWNER_SHORT_LABEL_MAX} characters`,
  saveFailed: "Failed to save owner",
  deleteFailed: "Failed to delete owner",
  save: "Save Changes",
  saving: "Saving...",
  cancel: "Cancel",
  edit: "Edit",
  delete: "Delete",
  actions: "Actions",
  deleteTitle: "Delete Owner",
  deleteBody: (name) => `Delete "${name}"? Its platforms become unassigned and are shown only in ${HANE_LABEL}. This action cannot be undone.`,
  platformOwner: "Owner",
  platformUnassigned: "Unassigned",
  platformDisplayName: "Display name",
  platformDisplayNamePlaceholder: 'Plain institution name, e.g. "Exchange X"'
};

// src/lib/owners/scope.ts
function hasOwnerViews(owners) {
  return owners.length >= MIN_OWNERS_FOR_VIEWS;
}
function resolveOwnerView(stored, owners) {
  if (!hasOwnerViews(owners) || !stored || stored === HANE_VIEW) return HANE_VIEW;
  return owners.some((o) => o.id === stored) ? stored : HANE_VIEW;
}
function ownerOfPlatform(platform, owners) {
  if (!platform.owner_id) return null;
  return owners.find((o) => o.id === platform.owner_id) ?? null;
}
function platformLabel(platform, view, owners) {
  if (!hasOwnerViews(owners)) return platform.name;
  const plain = platform.display_name || platform.name;
  if (view !== HANE_VIEW) return plain;
  const owner = ownerOfPlatform(platform, owners);
  return owner ? `${plain}${OWNER_LABEL_SEPARATOR}${owner.short_label}` : platform.name;
}
function platformsInScope(platforms, view, owners) {
  if (view === HANE_VIEW || !hasOwnerViews(owners)) return platforms;
  return platforms.filter((p) => p.owner_id === view);
}
function filterByPlatformIds(rows, platformIds) {
  return rows.filter((r) => platformIds.has(r.platform_id));
}

// src/lib/transactions/importRows.ts
var TYPE_ALIASES = {
  buy: "buy",
  bought: "buy",
  purchase: "buy",
  al\u0131\u015F: "buy",
  alis: "buy",
  sell: "sell",
  sold: "sell",
  sat\u0131\u015F: "sell",
  satis: "sell",
  transfer_in: "transfer_in",
  "transfer in": "transfer_in",
  deposit: "transfer_in",
  transfer_out: "transfer_out",
  "transfer out": "transfer_out",
  withdrawal: "transfer_out",
  withdraw: "transfer_out",
  dividend: "dividend",
  div: "dividend",
  temett\u00FC: "dividend",
  temettu: "dividend",
  interest: "interest",
  faiz: "interest",
  fee: "fee"
};
function normalizeType(raw) {
  const key = raw.trim().toLowerCase();
  const found = TYPE_ALIASES[key];
  if (found) return found;
  if (USER_PICKABLE_TYPES.includes(key)) {
    return key;
  }
  return null;
}
function normalizeCurrency(raw) {
  const upper = raw.trim().toUpperCase();
  if (SUPPORTED_FIAT_CURRENCIES.includes(upper)) return upper;
  if (raw.includes("$")) return "USD";
  if (raw.includes("\u20BA") || /\btl\b/i.test(raw)) return "TRY";
  if (raw.includes("\u20AC")) return "EUR";
  return "";
}
function buildAssetLookup(assets) {
  const lookup = /* @__PURE__ */ new Map();
  for (const a of assets) {
    lookup.set(a.ticker.toLowerCase(), a.id);
    lookup.set(a.name.toLowerCase(), a.id);
  }
  return lookup;
}
function matchKey(raw) {
  return raw.toLowerCase().replace(/[·•]/g, " ").replace(/\s+/g, " ").trim();
}
function resolvePlatform(raw, platforms, owners = []) {
  const lower = raw.trim().toLowerCase();
  const exact = platforms.filter((p) => p.name.toLowerCase() === lower);
  if (exact.length > 0) return {
    id: exact[exact.length - 1].id
  };
  if (!lower || !hasOwnerViews(owners)) return {
    id: null,
    candidates: []
  };
  const key = matchKey(raw);
  const pick = (hits) => hits.length === 1 ? {
    id: hits[0].id
  } : {
    id: null,
    candidates: hits.map((p) => platformLabel(p, HANE_VIEW, owners))
  };
  const byLabel = platforms.filter((p) => {
    if (matchKey(p.name) === key) return true;
    const owner = ownerOfPlatform(p, owners);
    return !!owner && matchKey(`${p.display_name || p.name} ${owner.short_label}`) === key;
  });
  if (byLabel.length > 0) return pick(byLabel);
  return pick(platforms.filter((p) => !!p.display_name && matchKey(p.display_name) === key));
}
function platformMatchError(raw, match) {
  if (match.id !== null) return null;
  if (match.candidates.length === 0) return `Unknown platform "${raw}"`;
  return `Platform "${raw}" is ambiguous \u2014 which owner's? One of: ${match.candidates.map((c) => `"${c}"`).join(", ")}`;
}
function buildBulkPayload(row) {
  const amount = bn(row.amount);
  const unitPrice = bn(row.unitPrice || "0");
  const totalCost = amount.times(unitPrice);
  const fee = row.fee ? bn(row.fee) : bn(0);
  return {
    asset_id: row.assetId,
    platform_id: row.platformId,
    type: row.type,
    date: `${row.date}T00:00:00Z`,
    amount: amount.toFixed(),
    unit_price: unitPrice.toFixed(),
    price_currency: row.priceCurrency,
    total_cost: totalCost.toFixed(),
    fee: fee.toFixed(),
    fee_currency: row.fee ? row.priceCurrency : null,
    related_asset_id: row.relatedAssetId ?? null,
    notes: row.notes || null,
    // Bulk buys debit cash on their own platform so portfolio totals
    // don't inflate; sells already auto-credit cash in the RPC.
    funding_platform_id: row.type === TRANSACTION_TYPES.BUY ? row.platformId : null
  };
}

// src/lib/owners/snapshots.ts
var DEFAULT_PLATFORM_COLOR = "#6366f1";
function add(map, key, usd, tryVal) {
  const cur = map.get(key) ?? {
    usd: BN_ZERO,
    try: BN_ZERO
  };
  map.set(key, {
    usd: cur.usd.plus(bn(usd)),
    try: cur.try.plus(bn(tryVal))
  });
}
function pctOf(usd, total) {
  return total.isGreaterThan(0) ? usd.div(total).times(BN_HUNDRED).toNumber() : 0;
}
function deriveOwnerSnapshot(snapshot, ownerPlatformNames, assetsByTicker) {
  const breakdown = snapshot.breakdown;
  if (!breakdown?.by_asset) return null;
  const byAsset = breakdown.by_asset.filter((a) => ownerPlatformNames.has(a.platform));
  const platforms = /* @__PURE__ */ new Map();
  const categories = /* @__PURE__ */ new Map();
  const tags = /* @__PURE__ */ new Map();
  let totalUsd = BN_ZERO;
  let totalTry = BN_ZERO;
  for (const a of byAsset) {
    totalUsd = totalUsd.plus(bn(a.value_usd));
    totalTry = totalTry.plus(bn(a.value_try));
    add(platforms, a.platform, a.value_usd, a.value_try);
    const asset = assetsByTicker.get(a.ticker);
    if (!asset) continue;
    add(categories, asset.category, a.value_usd, a.value_try);
    for (const tag of asset.tags ?? []) add(tags, tag, a.value_usd, a.value_try);
  }
  const group = (map) => {
    const out = {};
    for (const [k, v] of map) {
      out[k] = {
        usd: v.usd.toNumber(),
        try: v.try.toNumber(),
        pct: pctOf(v.usd, totalUsd)
      };
    }
    return out;
  };
  const byPlatform = {};
  for (const [name, v] of platforms) {
    byPlatform[name] = {
      usd: v.usd.toNumber(),
      try: v.try.toNumber(),
      color: breakdown.by_platform?.[name]?.color ?? DEFAULT_PLATFORM_COLOR,
      pct: pctOf(v.usd, totalUsd)
    };
  }
  return {
    ...snapshot,
    total_usd: totalUsd.toNumber(),
    total_try: totalTry.toNumber(),
    breakdown: {
      rates: breakdown.rates,
      by_category: group(categories),
      by_platform: byPlatform,
      by_tag: group(tags),
      by_asset: byAsset
    }
  };
}
function deriveOwnerSnapshots(snapshots, ownerPlatformNames, assetsByTicker) {
  const out = [];
  for (const s of snapshots) {
    const d = deriveOwnerSnapshot(s, ownerPlatformNames, assetsByTicker);
    if (d) out.push(d);
  }
  return out;
}
function assetGroupingByTicker(assets) {
  return new Map(assets.map((a) => [
    a.ticker,
    {
      category: a.category,
      tags: a.tags
    }
  ]));
}

// src/lib/mcp/ownerScope.ts
function describeOwners(owners) {
  return owners.map((o) => ({
    name: o.name,
    short_label: o.short_label
  }));
}
function resolveOwnerArg(arg, owners) {
  const key = arg?.trim().toLowerCase() ?? "";
  if (!key || key === HANE_VIEW || key === HANE_LABEL.toLowerCase()) return {
    view: HANE_VIEW,
    error: null
  };
  const hits = owners.filter((o) => o.name.toLowerCase() === key || o.short_label.toLowerCase() === key);
  if (hits.length === 1) return {
    view: resolveOwnerView(hits[0].id, owners),
    error: null
  };
  const known = owners.map((o) => `${o.name} (${o.short_label})`).join(", ");
  return {
    view: null,
    error: hits.length ? `Owner "${arg}" is ambiguous: ${hits.map((o) => o.name).join(", ")}` : known ? `Unknown owner "${arg}". Owners: ${known}; omit for ${HANE_LABEL} (everyone).` : `Unknown owner "${arg}": no owners are set up; omit the owner.`
  };
}
function connectorScope(platforms, owners, view) {
  const isHane = view === HANE_VIEW;
  const inScope = platformsInScope(platforms, view, owners);
  const platformIds = new Set(inScope.map((p) => p.id));
  const platformNames = new Set(inScope.map((p) => p.name));
  const byId = new Map(platforms.map((p) => [
    p.id,
    p
  ]));
  return {
    view,
    ownerViews: hasOwnerViews(owners),
    viewName: isHane ? HANE_LABEL : owners.find((o) => o.id === view)?.name ?? HANE_LABEL,
    platforms: inScope,
    platformIds,
    label: (id) => {
      const p = byId.get(id);
      return p ? platformLabel(p, view, owners) : null;
    },
    resolvePlatform: (raw) => resolvePlatform(raw, inScope, owners),
    scopeData: (data) => isHane ? data : {
      ...data,
      holdings: filterByPlatformIds(data.holdings, platformIds),
      transactions: filterByPlatformIds(data.transactions, platformIds),
      snapshots: deriveOwnerSnapshots(data.snapshots, platformNames, assetGroupingByTicker(data.assets))
    }
  };
}
function ownerNameOf(platform, owners) {
  if (!platform || !hasOwnerViews(owners)) return null;
  return ownerOfPlatform(platform, owners)?.name ?? null;
}

// src/components/transactions/sheet/validation.ts
var ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function validateField(field, value, row) {
  switch (field) {
    case "date": {
      if (!value) return "Date is required";
      if (!ISO_DATE_RE.test(value)) return "Use YYYY-MM-DD";
      if (value > homeDayIso()) return "Date is in the future";
      return null;
    }
    case "assetId":
      if (!value) return "Asset is required";
      return null;
    case "platformId":
      return value ? null : "Platform is required";
    case "type":
      return USER_PICKABLE_TYPES.includes(value) ? null : "Pick a valid type";
    case "amount": {
      if (!value) return "Amount is required";
      const n = bn(value);
      if (n.isNaN()) return "Not a number";
      if (row.type === "fee") {
        if (n.lt(0)) return "Fee cannot be negative";
      } else if (!n.gt(0)) {
        return "Amount must be > 0";
      }
      return null;
    }
    case "unitPrice": {
      const requiresPrice = row.type === "buy" || row.type === "sell" || row.type === "dividend" || row.type === "interest";
      if (!requiresPrice) return null;
      if (!value) return "Unit price is required";
      const n = bn(value);
      if (n.isNaN()) return "Not a number";
      if (n.lt(0)) return "Cannot be negative";
      return null;
    }
    case "priceCurrency":
      return SUPPORTED_FIAT_CURRENCIES.includes(value) ? null : "Pick a supported currency";
    case "fee": {
      if (!value) return null;
      const n = bn(value);
      if (n.isNaN()) return "Not a number";
      if (n.lt(0)) return "Cannot be negative";
      return null;
    }
    case "notes":
      return value.length > 500 ? "Max 500 chars" : null;
    default:
      return null;
  }
}
function validateRow(row) {
  const errors = {};
  const fields = [
    "date",
    "assetId",
    "platformId",
    "type",
    "amount",
    "unitPrice",
    "priceCurrency",
    "fee",
    "notes"
  ];
  for (const f of fields) {
    const e = validateField(f, String(row[f] ?? ""), row);
    if (e) errors[f] = e;
  }
  return errors;
}

// src/components/transactions/sheet/sentinel.ts
var NEW_ASSET_PREFIX = "new:";
function isNewAssetSentinel(assetId) {
  return assetId.startsWith(NEW_ASSET_PREFIX);
}

// src/components/transactions/sheet/dedupeImportedRows.ts
function normNum(raw) {
  return bn(raw.trim()).toString();
}
function dedupKey(c) {
  return [
    c.date,
    c.assetId,
    c.type,
    normNum(c.amount),
    normNum(c.unitPrice),
    c.priceCurrency.trim().toUpperCase()
  ].join("|");
}
function dedupeImportedRows(parsed, existing) {
  const budget = /* @__PURE__ */ new Map();
  for (const e of existing) {
    if (isNewAssetSentinel(e.assetId)) continue;
    const key = dedupKey(e);
    budget.set(key, (budget.get(key) ?? 0) + 1);
  }
  const kept = [];
  let duplicates = 0;
  for (const p of parsed) {
    const key = dedupKey(p);
    const remaining = isNewAssetSentinel(p.assetId) ? 0 : budget.get(key) ?? 0;
    if (remaining > 0) {
      budget.set(key, remaining - 1);
      duplicates++;
    } else {
      kept.push(p);
    }
  }
  return {
    kept,
    duplicates
  };
}

// src/lib/mcp/prepareTransactions.ts
var FUNDING_CASH = "cash";
var FUNDING_EXTERNAL = "external";
var EXTERNAL_LABEL = "External cash (no deduction)";
var MAX_BATCH_ROWS = 100;
var str = (v) => v == null ? "" : String(v).trim();
function prepareTransactions(drafts, ctx) {
  const assetLookup = buildAssetLookup(ctx.assets);
  const owners = ctx.owners ?? [];
  const assetById = new Map(ctx.assets.map((a) => [
    a.id,
    a
  ]));
  const platformById = new Map(ctx.platforms.map((p) => [
    p.id,
    p
  ]));
  const running = new Map(ctx.balances);
  const rows = drafts.map((d, index) => {
    const errors = [];
    const warnings = [];
    const assetId = assetLookup.get(str(d.asset).toLowerCase()) ?? "";
    if (!assetId) errors.push(`Unknown asset "${str(d.asset)}" \u2014 not in the catalog`);
    const asset = assetById.get(assetId);
    const platformMatch = resolvePlatform(str(d.platform), ctx.platforms, owners);
    const platformId = platformMatch.id ?? "";
    const platformError = platformMatchError(str(d.platform), platformMatch);
    if (platformError) errors.push(platformError);
    const type = normalizeType(str(d.type));
    if (!type) errors.push(`Unknown type "${str(d.type)}"`);
    let relatedAssetId = null;
    if (str(d.related_asset)) {
      relatedAssetId = assetLookup.get(str(d.related_asset).toLowerCase()) ?? null;
      if (!relatedAssetId) errors.push(`Unknown related asset "${str(d.related_asset)}"`);
    }
    const currency = str(d.currency) ? normalizeCurrency(str(d.currency)) || str(d.currency).toUpperCase() : asset ? assetNativeCurrency(asset) : "";
    if (asset && str(d.currency) && currency !== assetNativeCurrency(asset)) {
      warnings.push(`Price currency ${currency} differs from the asset's native ${assetNativeCurrency(asset)}`);
    }
    const fundingRaw = str(d.funding);
    const fundingKey = fundingRaw.toUpperCase();
    let funding = null;
    if (type === TRANSACTION_TYPES.BUY) {
      if (!fundingRaw || fundingKey === FUNDING_CASH.toUpperCase() || fundingKey === currency) {
        funding = {
          external: false,
          assetId: null,
          ticker: currency
        };
      } else if (fundingKey === FUNDING_EXTERNAL.toUpperCase()) {
        funding = {
          external: true
        };
      } else {
        const coin = ctx.assets.find((a) => a.ticker.toUpperCase() === fundingKey && isSettlementStablecoin(a));
        if (!coin) {
          errors.push(`funding: "${fundingRaw}" is not a funding source \u2014 use "${FUNDING_CASH}", "${FUNDING_EXTERNAL}" or a settlement stablecoin (${[
            ...SETTLEMENT_STABLECOIN_TICKERS
          ].join(", ")})`);
        } else if (currency !== DEFAULT_CURRENCY) {
          errors.push(`funding: ${coin.ticker} can only fund a ${DEFAULT_CURRENCY}-priced buy (this one is ${currency})`);
        } else {
          funding = {
            external: false,
            assetId: coin.id,
            ticker: coin.ticker
          };
        }
      }
    } else if (type && fundingRaw) {
      errors.push(`funding: only a buy has a funding source (this row is a ${type})`);
    }
    const fields = {
      date: str(d.date).slice(0, 10),
      assetId,
      platformId,
      type: type ?? "buy",
      amount: str(d.quantity),
      unitPrice: str(d.unit_price),
      priceCurrency: currency,
      fee: str(d.fee),
      notes: str(d.notes),
      relatedAssetId
    };
    if (type) {
      const fieldErrors = validateRow({
        ...fields,
        rowKey: String(index),
        txId: null,
        status: "new",
        original: null,
        errors: {},
        saveError: null
      });
      delete fieldErrors.assetId;
      delete fieldErrors.platformId;
      delete fieldErrors.type;
      for (const [field, msg] of Object.entries(fieldErrors)) errors.push(`${field}: ${msg}`);
    }
    if (type && assetId && platformId && !bn(fields.amount).isNaN()) {
      const key = `${assetId}|${platformId}`;
      const before = bn(running.get(key) ?? "0");
      const amount = bn(fields.amount);
      const after = ADD_TYPES.has(type) ? before.plus(amount) : SUBTRACT_TYPES.has(type) ? before.minus(amount) : before;
      if (BALANCE_LIMITED_TYPES.has(type) && amount.gt(before)) {
        warnings.push(`Exceeds the current balance on this platform (${before.toFixed()})`);
      }
      running.set(key, after.toFixed());
    }
    const total = bn(fields.amount || "0").times(bn(fields.unitPrice || "0"));
    const platform = platformById.get(platformId);
    const platformName = platform ? platformLabel(platform, HANE_VIEW, owners) : null;
    return {
      index,
      fields,
      funding,
      errors,
      warnings,
      normalized: {
        date: fields.date,
        asset: asset?.ticker ?? null,
        asset_name: asset?.name ?? null,
        platform: platformName,
        owner: ownerNameOf(platform, owners),
        type: type ?? str(d.type),
        quantity: fields.amount,
        unit_price: fields.unitPrice,
        currency,
        total: total.isNaN() ? "" : total.toFixed(),
        fee: fields.fee,
        notes: fields.notes,
        related_asset: relatedAssetId ? assetById.get(relatedAssetId)?.ticker ?? null : null,
        funding: !funding ? null : funding.external ? EXTERNAL_LABEL : `${platformName ?? str(d.platform)} \u2014 ${funding.ticker}`
      }
    };
  });
  const { kept } = dedupeImportedRows(rows.map((r) => ({
    index: r.index,
    date: r.fields.date,
    assetId: r.fields.assetId,
    type: r.fields.type,
    amount: r.fields.amount,
    unitPrice: r.fields.unitPrice,
    priceCurrency: r.fields.priceCurrency
  })), ctx.existing);
  const keptIdx = new Set(kept.map((k) => k.index));
  return rows.map((r) => ({
    index: r.index,
    payload: r.errors.length === 0 ? withFunding(buildBulkPayload(r.fields), r.funding) : null,
    errors: r.errors,
    warnings: r.warnings,
    likely_duplicate: !keptIdx.has(r.index),
    normalized: r.normalized
  }));
}
function withFunding(payload, funding) {
  if (!funding) return payload;
  if (funding.external) return {
    ...payload,
    funding_platform_id: null
  };
  return funding.assetId ? {
    ...payload,
    funding_asset_id: funding.assetId
  } : payload;
}
export {
  CASH_LEG_TYPES,
  HANE_VIEW,
  MAX_BATCH_ROWS,
  USER_PICKABLE_TYPES,
  buildAssetLookup,
  connectorScope,
  describeOwners,
  hasOwnerViews,
  homeDayIso,
  listHoldings,
  normalizeType,
  platformLabel,
  platformMatchError,
  portfolioSummary,
  prepareTransactions,
  resolveOwnerArg
};
