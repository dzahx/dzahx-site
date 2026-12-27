/* Only exact reviewed fixed five-choice sets may be used. */
const rw1217Reviewed = [{"id":1,"word":"broad","correct":"広い","wrong":["野蛮な","計算された","穏やかな","能力がある"],"file":"b.html","row":31},{"id":2,"word":"narrow","correct":"狭い","wrong":["不快な","国家の","出生地の","自然の"],"file":"m-n.html","row":55},{"id":4,"word":"shallow","correct":"浅い","wrong":["恥ずべき","定型のない","鋭い","全くの"],"file":"s.html","row":27},{"id":5,"word":"superficial","correct":"表面的な","wrong":["余分な","優れた","迷信の","最高の"],"file":"s.html","row":97},{"id":6,"word":"profound","correct":"深い","wrong":["進歩的な","長期の","有名な","前途有望な"],"file":"p-q.html","row":70},{"id":7,"word":"horizontal","correct":"水平な","wrong":["恐ろしい","手厚くもてなす","敵の","家族の"],"file":"h-i.html","row":20},{"id":8,"word":"vertical","correct":"垂直の","wrong":["乱暴な","事実上の","目に見える","視覚の"],"file":"v-y.html","row":11},{"id":13,"word":"compulsory","correct":"強制的な","wrong":["うぬぼれの強い","考えられる","簡潔な","決定的な"],"file":"c.html","row":53}];
function rw1217ChoiceAllowed(file,q) {
 const key=a=>JSON.stringify([...a].sort());
 return rw1217Reviewed.some(r=>r.file===file && r.word===q.word &&
   r.correct===q.correct && key(r.wrong)===key(q.wrong));
}
