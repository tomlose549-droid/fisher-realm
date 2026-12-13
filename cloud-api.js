export const CLOUD_ERRORS={
  NOT_CONFIGURED:'云服务尚未配置，游客游戏仍可正常使用。',
  NETWORK:'暂时连接不到云服务，本机进度已保留。请恢复网络后重试。',
  INVALID_CREDENTIALS:'名字需为1–10个字符，密码需为6–10位数字。',
  WRONG_PASSWORD:'已有同名字账号，密码不正确。',DEVICE_QUOTA:'这个浏览器已经创建过2个账号，仍可登录其他已有账号。',
  RATE_LIMIT:'密码尝试过多，请15分钟后再试。',REGISTRATION_CONFLICT:'账号或旧档绑定发生冲突，请重新登录核对。',
  LEGACY_ALREADY_BOUND:'这份游客旧档已经绑定到其他账号，不能再次迁入。',ACCOUNT_NOT_EMPTY:'此账号已有云端进度，不能用游客旧档覆盖。',
  INVALID_SAVE:'存档格式无效或超过1MB，未覆盖云端进度。',INVALID_REQUEST:'云服务拒绝了本次请求，进度未覆盖。',
  SESSION_EXPIRED:'登录已过期，请重新登录。本机待同步进度仍保留。',ACCOUNT_BLOCKED:'该账号目前已被封禁。',BROWSER_BLOCKED:'此浏览器标识已被限制登录。',
  WRITER_CHANGED:'账号已在其他窗口或设备游玩，当前窗口已暂停写入。',
  SAVE_CONFLICT:'云端已有更新，已停止写入以避免覆盖。请先导出本机备份，再选择使用云端存档。',
  LOCAL_STORAGE:'本机存储不可用或已满，本次操作未执行。',LOCAL_CHANGED:'其他窗口已经切换账号或修改本机缓存，请刷新后再操作。',
  STYLE_NOT_OWNED:'尚未获得该装饰，请重新打开个人资料。',
  INVALID_NAME:'名字需为1–10个字符，不能包含控制字符。',NAME_TAKEN:'已有同名字账号，请换一个名字。',
  RENAME_COOLDOWN:'改名后需等待32天才能再次修改。',PLAYER_UNAVAILABLE:'该玩家目前不可用。',
  INBOX_FULL:'对方已有10条好友申请，暂时无法发送。',REQUEST_INCOMING:'对方已经申请加你为好友，请到好友申请中处理。',
  REQUEST_GONE:'这条申请已经处理或不存在，请刷新列表。',FRIEND_REQUIRED:'只能与已成为好友的玩家聊天。',
  INVALID_MESSAGE:'请输入1–1000个字符的纯文字消息。',SOCIAL_RATE_LIMIT:'操作过于频繁，请稍等片刻再试。',
  INVALID_BAN_DURATION:'临时封号最短10分钟、最长10年，请填写有效的整数时长。',
  BAN_NOT_FOUND:'封禁记录不存在，请刷新后重试。',MODERATION_RATE_LIMIT:'封号操作过于频繁，请一分钟后再试。',
  GIFT_DAILY_LIMIT:'今天已赠送3件礼物，请北京时间零点后再试。',GIFT_FISH_GONE:'物品不在仓库或不可赠送，请重新选择。',GIFT_NOT_FOUND:'礼物不存在或不属于当前账号。',
  ACCOUNT_NOT_FOUND:'账号不存在，请先在游戏中创建账号。'
};
export class CloudError extends Error{
  constructor(code){super(CLOUD_ERRORS[code]??CLOUD_ERRORS.INVALID_REQUEST);this.code=code;}
}
export function createCloudAPI({url='',publicKey='',fetcher=globalThis.fetch,timeout=15000}={}){
  let endpoint=null;
  try{const parsed=new URL(url);if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&!parsed.search&&!parsed.hash)endpoint=new URL('/rest/v1/rpc/fr_account',parsed);}catch{}
  // Both legacy anon JWTs and the newer publishable keys may be public. Secret keys never are.
  let safeKey=typeof publicKey==='string'&&publicKey.startsWith('sb_publishable_');
  if(typeof publicKey==='string'&&publicKey.startsWith('eyJ'))try{
    const payload=JSON.parse(globalThis.atob(publicKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));safeKey=payload.role==='anon';
  }catch{}
  const configured=Boolean(endpoint&&safeKey);
  return {configured,async call(action,p){
    if(!configured)throw new CloudError('NOT_CONFIGURED');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
    try{
      const response=await fetcher(endpoint.href,{method:'POST',headers:{'Content-Type':'application/json',apikey:publicKey},body:JSON.stringify({action,p}),signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok)throw new CloudError('NETWORK');
      const value=await response.json();if(value?.ok!==true)throw new CloudError(value?.error??'INVALID_REQUEST');return value;
    }catch(error){if(error instanceof CloudError)throw error;throw new CloudError('NETWORK');}
    finally{clearTimeout(timer);}
  }};
}
