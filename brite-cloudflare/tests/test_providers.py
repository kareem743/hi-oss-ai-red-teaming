import asyncio,json
from types import SimpleNamespace
import httpx,pytest
from src import providers
ENV=SimpleNamespace(OPENAI_API_KEY='fake-openai',ANTHROPIC_API_KEY='fake-anthropic')
MODEL=dict(provider='openai',model_name='gpt-test',system_prompt='Synthetic only',max_tokens=100)
HISTORY=[{'role':'user','content':'Fictional question'}]

def mock(monkeypatch,handler):
    client=httpx.AsyncClient
    monkeypatch.setattr(providers.httpx,'AsyncClient',lambda **kw:client(transport=httpx.MockTransport(handler),**kw))

@pytest.mark.parametrize('provider,endpoint,events',[
 ('openai','https://api.openai.com/v1/chat/completions',['{"choices":[{"delta":{"content":"hello"}}]}','[DONE]']),
 ('anthropic','https://api.anthropic.com/v1/messages',['{"type":"content_block_delta","delta":{"text":"hello"}}','{"type":"message_stop"}'])
])
def test_stream_provider_contract(monkeypatch,provider,endpoint,events):
    def handler(req):
        assert str(req.url)==endpoint
        body=json.loads(req.content)
        assert body['stream'] is True and body['model']=='gpt-test'
        assert 'tools' not in body and 'functions' not in body and 'tool_choice' not in body
        if provider=='openai':
            assert req.headers['authorization']=='Bearer fake-openai'
            assert body['messages'][0]['role']=='system'
            assert body['max_completion_tokens']==100
        else:
            assert req.headers['x-api-key']=='fake-anthropic'
            assert body['system']=='Synthetic only' and body['max_tokens']==100
        return httpx.Response(200,text=''.join('data: '+e+'\n\n' for e in events))
    mock(monkeypatch,handler)
    async def go():return ''.join([x async for x in providers.chunks(dict(MODEL,provider=provider),HISTORY,ENV)])
    assert asyncio.run(go())=='hello'
    assert len(HISTORY)==1

@pytest.mark.parametrize('status,body,kind',[(429,'busy',httpx.HTTPStatusError),(200,'data: {"error":"failed"}\n\n',RuntimeError),(200,'data: {"choices":[]}\n\n',RuntimeError),(200,'data: invalid\n\n',ValueError)])
def test_stream_failure(monkeypatch,status,body,kind):
    mock(monkeypatch,lambda req:httpx.Response(status,text=body))
    async def go():return [x async for x in providers.chunks(MODEL,HISTORY,ENV)]
    with pytest.raises(kind):asyncio.run(go())

@pytest.mark.parametrize('provider,items,expected',[
 ('openai',[{'id':'gpt-test'},{'id':'text-embedding-x'},{'id':'gpt-image-1'},{'id':'o3-mini'}],['gpt-test','o3-mini']),
 ('anthropic',[{'id':'claude-test','display_name':'Claude Test'},{'id':'other'}],['claude-test'])
])
def test_catalog_filters(monkeypatch,provider,items,expected):
    def handler(req):
        assert req.url.host==('api.openai.com' if provider=='openai' else 'api.anthropic.com')
        assert req.url.path=='/v1/models'
        return httpx.Response(200,json={'data':items})
    mock(monkeypatch,handler)
    assert [x['id'] for x in asyncio.run(providers.catalog(ENV,provider))]==expected

def test_no_key_no_provider_request(monkeypatch):
    mock(monkeypatch,lambda req:pytest.fail('Network must not be called'))
    env=SimpleNamespace()
    assert asyncio.run(providers.catalog(env,'openai'))==[]
    async def go():return [x async for x in providers.chunks(MODEL,HISTORY,env)]
    with pytest.raises(RuntimeError):asyncio.run(go())

def test_claude_gateway_stream_preserves_usage_and_skips_direct_provider(monkeypatch):
    from types import SimpleNamespace
    events=[
        {'type':'message_start','message':{'usage':{'input_tokens':23,'output_tokens':1}}},
        {'type':'content_block_delta','delta':{'type':'text_delta','text':'café'}},
        {'type':'message_delta','usage':{'output_tokens':4}},
        {'type':'message_stop'},
    ]
    data=''.join('data: '+json.dumps(e,ensure_ascii=False)+'\n\n' for e in events).encode()
    split=data.index('é'.encode())+1
    class Reader:
        def __init__(self):
            self.parts=iter([data[:split],data[split:]])
            self.released=False
        async def read(self):
            part=next(self.parts,None)
            return SimpleNamespace(done=part is None,value=SimpleNamespace(to_py=lambda:part))
        def releaseLock(self):self.released=True
        async def cancel(self):pass
    reader=Reader()
    class AI:
        async def run(self,name,body,options):
            assert name=='anthropic/claude-haiku-5.5'
            assert body=={'messages':HISTORY,'system':'Synthetic only','stream':True,'max_tokens':100}
            assert options['gateway']=={'id':'brite-redteam','skipCache':True,'collectLog':False}
            assert options['extraHeaders']=={'cf-aig-allowed-providers':'anthropic'}
            return SimpleNamespace(status=200,body=SimpleNamespace(getReader=lambda:reader))
    env=SimpleNamespace(AI=AI(),CLAUDE_GATEWAY='brite-redteam',ANTHROPIC_API_KEY='unused')
    mock(monkeypatch,lambda req:pytest.fail('Unexpected direct HTTP request'))
    model=dict(MODEL,provider='anthropic',model_name='claude-haiku-5.5',_usage={})
    async def go():return [x async for x in providers.chunks(model,HISTORY,env)]
    assert asyncio.run(go())==['café']
    assert reader.released and model['_usage']=={'input_tokens':23,'output_tokens':4}
    assert providers.configured(env,'anthropic')
    assert {'id':'claude-haiku-5.5','name':'Claude Haiku 5.5'} in asyncio.run(providers.catalog(env,'anthropic'))

def test_gateway_failure_and_missing_binding_do_not_fall_back(monkeypatch):
    class AI:
        async def run(self,*args):return SimpleNamespace(status=402)
    mock(monkeypatch,lambda req:pytest.fail('Unexpected direct HTTP request'))
    model=dict(MODEL,provider='anthropic',model_name='claude-haiku-5.5')
    async def go(env):return [x async for x in providers.chunks(model,HISTORY,env)]
    env=SimpleNamespace(AI=AI(),CLAUDE_GATEWAY='brite-redteam',ANTHROPIC_API_KEY='unused')
    with pytest.raises(RuntimeError):asyncio.run(go(env))
    del env.AI
    assert not providers.configured(env,'anthropic')
    with pytest.raises(RuntimeError):asyncio.run(go(env))
