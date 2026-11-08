// From bbloomf/jgabc transcriber.html.js and util.js (public domain).
// Core underlay functions only; browser event handlers are excluded.
var regexToneModifiers = /(')|(\.{1,2})|(_{1,4}0?)/g
var regexTones = new RegExp("([/ ,;:`]+)|((?:[fF]|[cC][bB]?)[1-4])|(?:(-)?(([A-M])|([a-m]))(([Vv]{1,3})|(s{1,3})|((<)|(>)|(~))|(w)|(o)|(O)|((x)|(y))|(q)|((R)|(r0)|(r(?![1-5])))|(r[1-5])|(\\+))?((?:" + regexToneModifiers.source.replace(/\((?!\?:)/g,"(?:") + ")*)(?:\\[([^\\]]*)(?:]|$))?|(z0))","g");
var hy_options = {
  minLength:2
};
//var regexGabc = /(((?:([`,;:]\d*)|([cf]b?[1-4]))+)|(\S+))(?:\s+|$)/ig;
  var regexGabc = /(((?:([`,;:][\d'_]*z?)|([cf]b?[1-4]))+)|([^\s\\]+|(?=\\)))(?:\s+|$|\\(.|$))/ig;
var emptyGabc={gabc:'()',hasSyllable:true};
var emptySylElision={syl:'',punctuation:'',elision:1};
var _hymnGabcMap=[],
    _textGabcMap=[];
var gabcStar;
function applyGabc(syl,gSyl,repeat,mapOffset,indexOffset) {
  var result = "",
      match,
      iG = 0,
      iT = 0,
      newLines = 0,
      elisionOn=0,
      elisionGabc,
      i, cSyl, cGabc,
      useElisionGabc=$("#cbElisionHasNote").prop('checked'),
      multipleVerses=$("#cbMultipleVerses").prop('checked') && repeat;
  if(!mapOffset){
    mapOffset=0;
  } else {
    ++mapOffset;
  }
  localStorage.elisionHasNote=useElisionGabc;
  if(multipleVerses) {
    var originalSyl = syl;
    syl = [];
    var passNum = 0;
    var iS = 0;
    for(i = 0; i < originalSyl.length; ++i) {
      cSyl = originalSyl[i];
      cGabc = gSyl[iG++]||emptyGabc;
      if(cGabc.isClef && (iG==1||i>0)){
        cGabc = gSyl[iG++]||emptyGabc;
      }
      
      if(passNum == 0) {
        syl[i] = [cSyl];
      } else {
        cSyl.syl = cSyl.syl.replace(/^\s+/,'');
        if(cSyl.syl) {
          if(cSyl.elision != syl[iS][0].elision) {
            if(cSyl.elision) {
              syl.splice(iS,0,[]);
              for(var j=passNum; j>0; --j) {
                syl[iS].push(emptySylElision);
              }
            } else {
              syl[iS++].push(emptySylElision);
            }
          }
          syl[iS].push(cSyl);
          ++iS;
        }
      }
      if(cSyl.elision || !cSyl.syl) --iG;
      if(iG >= gSyl.length) {
        iG = iS = 0;
        ++passNum;
      }
      cGabc = gSyl[iG]||emptyGabc;
      while(!cGabc.hasSyllable) {
        ++iG;
        if(iG >= gSyl.length && gSyl.length > 1) {
          iG = iS = 0;
          ++passNum;
        }
        cGabc = gSyl[iG]||emptyGabc;
      }
    }
  }
  iG = 0;
  for(i = 0; i < syl.length; ++i) {
    if(newLines > 0) {
      result+="\n".repeat(newLines);
      newLines = 0;
    }
    cSyl = syl[i];
    if(!elisionOn) cGabc = gSyl[iG++]||emptyGabc;
    if(cGabc.isClef && (iG==1||i>0)){
      _hymnGabcMap.push([result.length+mapOffset, cGabc.index+indexOffset]);
      result+=cGabc.gabc;
      cGabc = gSyl[iG++]||emptyGabc;
    }
    if(!multipleVerses) cSyl = [cSyl];
    for(var j = 0; j < cSyl.length; ++j) {
      var curSyl = cSyl[j];
      if(j > 0) {
        result+='|';
      }
      _textGabcMap.push([result.length+mapOffset - 1, curSyl.index - ((curSyl.syl.match(/^\s*/)[0]).length) + (syl.offset || 0)]);
      result+=curSyl.syl;
      if(curSyl.punctuation.length > 0) {
        if(curSyl.space && curSyl.punctuation.match(/(^|[^\\])\\$/)) {
          //if it ends with exactly one backslash, consider the following space as part of this syllable:
          if(curSyl.punctuation.length>1) result+=curSyl.punctuation.slice(0,-1);
          --iG;
          continue;
        } else if(curSyl.directive) {
          result += " ";
        }
        result+=curSyl.punctuation;
        if(curSyl.directive) result += "()";
      }
      if(j>0 && (curSyl.space||curSyl.punctuation)) result += ' ';
    }
    cSyl = cSyl[0];
    if(cSyl.syl || cSyl === emptySylElision) {
      if(cSyl.elision) {
        if(useElisionGabc) {
          if(!cGabc.tones || cGabc.tones.length<=1) {
            _hymnGabcMap.push([result.length+mapOffset, cGabc.index+indexOffset]);
            result+=cGabc.gabc.replace(/'/g,"");
            elisionOn=true;
          } else {
            if(!elisionGabc)elisionGabc=cGabc;
            _hymnGabcMap.push([result.length+mapOffset, cGabc.index+indexOffset]);
            result+='('+elisionGabc.tones[elisionOn]+')';
            ++elisionOn;
            if(elisionOn >= elisionGabc.tones.length) elisionOn = elisionGabc.tones.length-1;
            var temp=elisionGabc.tones.slice(elisionOn).join('');
            cGabc={tones:elisionGabc.tones,gabc:'('+temp+')',index:cGabc.index+elisionGabc.tones.join('').length-temp.length};
          }
        } else {
          result+='()';
          --iG;
        }
      } else {
        _hymnGabcMap.push([result.length+mapOffset, cGabc.index+indexOffset]);
        result+=cGabc.gabc;
        elisionGabc=null;
        elisionOn=0;
      }
    } else {
      iG--;
    }
    if(repeat && iG >= gSyl.length)
      iG = 0;
    if(!elisionOn) {
      cGabc = gSyl[iG]||emptyGabc;
      var flexOrMediant=false;
      if(cSyl.flex) {
        result+=' †';
        flexOrMediant=true;
      } else if(cSyl.mediant) {
        result+=' ' + gabcStar
        flexOrMediant=true;
      }
      while(!cGabc.hasSyllable) {
        if((!cGabc.isClef||(iG!=0 && i!=(syl.length-1)))&&((i==syl.length-1)||cSyl.space||cSyl.punctuation||!cGabc.isBar)) {
          if(flexOrMediant) {
            flexOrMediant=false;
          } else {
            result+=" ";
          }
          if(syl[i+1] && syl[i+1].directive) {
            curSyl = syl[++i];
            _textGabcMap.push([result.length+mapOffset - 1, curSyl.index - ((curSyl.syl.match(/^\s*/)[0]).length) + (syl.offset || 0)]);
            result+=curSyl.all;
          }
          _hymnGabcMap.push([result.length+mapOffset, cGabc.index+indexOffset]);
          result+=cGabc.gabc;
        }
        //newLines = 1;
        ++iG;
        if(repeat && iG >= gSyl.length && gSyl.length > 1) {
          iG = 0;
          //++newLines;
        }
        cGabc = gSyl[iG]||emptyGabc;
      }
      if(flexOrMediant) result+='()';
    }
  }
  return result;
}

var gSyl;
var syl;

function updateEditor() {
  if(!gSyl) updateGSyl();
  if(!syl)  updateSyl();

  var gsCount = gSyl.length;
  var sCount = syl.length;
  var count = Math.min(gsCount,sCount);
  var maxCount = Math.max(gsCount,sCount);
  var header = getHeader(localStorage.transcribeHeader||'');
  header["initial-style"] = (syl[0] && syl[0][0] && !syl[0][0].all.match(/^[A-Z]/))? '0' : '1';
  if((localStorage.selLanguage == 'en' || localStorage.selLanguage == 'vi' || localStorage.selLanguage == 'zh') && !("centering-scheme" in header)) {
    header["centering-scheme"] = 'english';
  } else if(("centering-scheme" in header) && header['centering-scheme'] != 'latin' && /^la/.exec(localStorage.selLanguage)) {
    delete header["centering-scheme"];
    delete header.centeringScheme;
  }
  var headerString = header.toString();
  var $gabc = $("#hymngabc");
  if($gabc.is(":visible")){
    var gabcVal = $gabc.val();
    var gabcHeader = getHeader(gabcVal);
    if(gabcHeader.toString()!=headerString){
      var txtGabc = $gabc[0],
          selStart = txtGabc.selectionStart,
          selEnd = txtGabc.selectionEnd,
          originalLength = gabcHeader.original.length
          offset = headerString.length - originalLength;
      if(selStart < originalLength){
        headerString = gabcHeader.original;
      } else {
        $gabc.val(headerString + gabcVal.slice(gabcHeader.original.length));
        if($gabc.is(":focus")){
          txtGabc.selectionStart = selStart + offset;
          txtGabc.selectionEnd = selEnd + offset;
        }
      }
    }
  }
  var result = headerString;
  _hymnGabcMap = [];
  _textGabcMap = [];
  for(var i=0; i<count; ++i) {
    result += applyGabc(syl[i],gSyl[i],i<maxCount-1,result.length,headerString.length) + '\n';
  }
  $("#editor").val(result)
    .off("keyup",updateBoth)
    .keyup()
    .keyup(updateBoth);
  updateLocalHeader();
}

function splitGabc(gabc,offset) {
  var gSyl = [];
  regexGabc.exec('');
  while((match = regexGabc.exec(gabc))) {
    var tone,tones=[],
        hasSyl = match[5],
        sylGabc = match[1],
        isClef = match[4],
        isBar = match[3],
        index = match.index + offset;
    regexTones.exec('');
    var nextIndex = match.index + match[0].length - 1;
    while(match[6] && regexGabc.lastIndex < gabc.length && (regexGabc.lastIndex--, match = regexGabc.exec(gabc))) {
      if(nextIndex != match.index) {
        sylGabc += gabc[nextIndex];
        if(match.index > nextIndex + 1) {
          regexGabc.lastIndex = nextIndex;
          break;
        }
      }
      hasSyl = hasSyl || match[5];
      sylGabc += match[1];
      isClef = isClef || match[4];
      isBar = isBar || match[3];
      nextIndex = match.index + match[0].length - 1;
    }
    while((tone=regexTones.exec(sylGabc))){
      tones.push(tone[0]);
    }
    gSyl.push({match: match,
               hasSyllable: hasSyl,
               gabc: '(' + sylGabc + ')',
               isClef: isClef,
               isBar: isBar,
               tones: tones,
               index: index
              });
  }
  return gSyl;
}

var _regexParens=/\(([^\s\)]*[aeiouyáéëíóúý?æœǽœ́][^\s\)]*)\)/;
function splitText(text) {
  switch($("#selLanguage").val()) {
    case 'en':
      return Syl.syllabify(text,'en');
    case 'pl':
      return Syl.syllabify(text,'pl');
    case 'it':
      return Syl.syllabify(text,'it');
    case 'la-liturgical':
      return Syl.syllabify(text,'la');
    case 'vi':
      return Syl.syllabify(text,'vi')
    case 'zh':
      return Syl.syllabify(text,'zh')
  }

  //for handling parenthesized elisions, we will remove the parentheses but keep track of where they were.
  var m;
  var ps=[];
  while(m=_regexParens.exec(text)){
    ps.push({i:m.index,len:m[1].length});
    text=text.slice(0,m.index) + m[1] + text.slice(m.index+m[0].length);
  }
  var pi=0;       //parenthesis index
  var cp=ps[pi];  //current parenthesis
  var syl = [];
  var index = 0,lastIndex = 0;
  while((m = regexLatin.exec(text))) {
    index = m.index;
    if(m[0].match(/^n[cg]u[aeiouyáéíóúý?æœǽœ́]/i)) {
      var lastSyl = syl.slice(-1);
      if(lastSyl) lastSyl = lastSyl[0];
      if(!lastSyl.space && !lastSyl.punctuation) {
        lastSyl.all +='n';
        lastSyl.syl +='n';
        lastSyl.sylnospace +='n';
        ++index;
        ++lastIndex;
        m[0] = m[0].slice(1);
        m[2] = m[2].slice(1);
        m[3] = m[3].slice(1);
      }
    }
    var subI=index+m[0].indexOf(m[2]);
    if(cp && cp.i>=subI && cp.i<(subI+m[2].length)){
      cp.i -= subI;
      m[2] = m[2].slice(0,cp.i) + "(" + m[2].slice(cp.i,cp.i+cp.len) + ")" + m[2].slice(cp.i+cp.len);
      cp.i += subI - (index+m[0].indexOf(m[3]));
      m[3] = m[3].slice(0,cp.i) + "(" + m[3].slice(cp.i,cp.i+cp.len) + ")" + m[3].slice(cp.i+cp.len);
      cp=ps[++pi];
    }
    if(index>lastIndex) {
      var lastSyl = text.slice(lastIndex,index);
      if(m[0].match(/^i$/i) && lastSyl.match(/<\/?$/) && text.substr(index+1,1).match(/^>/)) {
        ++index;
        syl.push(syllable(lastSyl+"i>",lastIndex,o_bi_formats.gabc));
        lastIndex = index+1;
        continue;
      }
      syl.push(syllable(lastSyl,lastIndex,o_bi_formats.gabc));
    }
    syl.push(syllable(m,undefined,o_bi_formats.gabc));
    lastIndex = index + m[0].length;
  }
  return syl;
}
