class_name Inflate
extends RefCounted
## Dekoder surowego DEFLATE (RFC 1951). Godot umie tylko zlib/gzip, a kody zapisu
## z wersji web (SKYBOSS2) są w formacie "deflate-raw".

const LEN_BASE := [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
const LEN_EXTRA := [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
const DIST_BASE := [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
const DIST_EXTRA := [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]
const CL_ORDER := [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

var _src: PackedByteArray
var _pos := 0
var _bit := 0
var _out := PackedByteArray()

static func inflate_raw(data: PackedByteArray) -> PackedByteArray:
	var d := Inflate.new()
	return d._run(data)

func _bits(n: int) -> int:
	var v := 0
	for i in n:
		if _pos >= _src.size(): return -1
		v |= ((_src[_pos] >> _bit) & 1) << i
		_bit += 1
		if _bit == 8:
			_bit = 0
			_pos += 1
	return v

## Buduje tablicę Huffmana: {counts, symbols}
func _build(lengths: Array) -> Dictionary:
	var counts := PackedInt32Array(); counts.resize(16)
	for l in lengths: counts[l] += 1
	counts[0] = 0
	var offs := PackedInt32Array(); offs.resize(16)
	for i in range(1, 16): offs[i] = offs[i - 1] + counts[i - 1]
	var syms := PackedInt32Array(); syms.resize(lengths.size())
	for i in lengths.size():
		if lengths[i] != 0:
			syms[offs[lengths[i]]] = i
			offs[lengths[i]] += 1
	return {"counts": counts, "symbols": syms}

func _decode(h: Dictionary) -> int:
	var code := 0; var first := 0; var index := 0
	var counts: PackedInt32Array = h.counts
	for len in range(1, 16):
		var b := _bits(1)
		if b < 0: return -1
		code |= b
		var count := counts[len]
		if code - count < first: return h.symbols[index + (code - first)]
		index += count
		first += count
		first <<= 1
		code <<= 1
	return -1

func _run(data: PackedByteArray) -> PackedByteArray:
	_src = data
	var fixed_lit: Dictionary
	var fixed_dist: Dictionary
	while true:
		var last := _bits(1)
		var type := _bits(2)
		if last < 0: break
		if type == 0:
			if _bit > 0:
				_bit = 0
				_pos += 1
			if _pos + 4 > _src.size(): break
			var ln := _src[_pos] | (_src[_pos + 1] << 8)
			_pos += 4
			_out.append_array(_src.slice(_pos, _pos + ln))
			_pos += ln
		elif type == 1 or type == 2:
			var lit: Dictionary
			var dst: Dictionary
			if type == 1:
				if fixed_lit.is_empty():
					var l := []
					for i in 288: l.append(8 if i < 144 else (9 if i < 256 else (7 if i < 280 else 8)))
					fixed_lit = _build(l)
					var d := []
					for i in 30: d.append(5)
					fixed_dist = _build(d)
				lit = fixed_lit; dst = fixed_dist
			else:
				var hlit := _bits(5) + 257
				var hdist := _bits(5) + 1
				var hclen := _bits(4) + 4
				var cl := []; cl.resize(19); cl.fill(0)
				for i in hclen: cl[CL_ORDER[i]] = _bits(3)
				var clh := _build(cl)
				var lens := []
				while lens.size() < hlit + hdist:
					var sym := _decode(clh)
					if sym < 0: return _out
					if sym < 16: lens.append(sym)
					elif sym == 16:
						var prev: int = lens[-1]
						for i in 3 + _bits(2): lens.append(prev)
					elif sym == 17:
						for i in 3 + _bits(3): lens.append(0)
					else:
						for i in 11 + _bits(7): lens.append(0)
				lit = _build(lens.slice(0, hlit))
				dst = _build(lens.slice(hlit, hlit + hdist))
			while true:
				var sym := _decode(lit)
				if sym < 0: return _out
				if sym < 256: _out.append(sym)
				elif sym == 256: break
				else:
					sym -= 257
					var length: int = LEN_BASE[sym] + _bits(LEN_EXTRA[sym])
					var ds := _decode(dst)
					if ds < 0: return _out
					var distance: int = DIST_BASE[ds] + _bits(DIST_EXTRA[ds])
					var start := _out.size() - distance
					for i in length: _out.append(_out[start + i])
		else:
			break
		if last == 1: break
	return _out
