import asyncio
import json
from urllib.parse import parse_qs, urlsplit

import httpx
from tests.local_runtime import LocalD1, runtime


class Feed:
    def __init__(self):
        self.item = dict(id='report-1', revision='a'*64, type='Operational problem',
                         month='2025-03', product=None, excerpt='The appointment was listed twice.')
        self.offline = False
        self.calls = 0

    async def fetch(self, url):
        self.calls += 1
        if self.offline:
            raise OSError('offline')
        single = 'id' in parse_qs(urlsplit(url).query)
        payload = self.item if single else dict(items=[self.item] if self.item else [], next_cursor=None)
        class Result:
            status = 404 if single and not payload else 200
            async def text(self):
                return json.dumps(payload)
        return Result()


def test_source_permissions_validation_and_history():
    async def go():
        d = LocalD1()
        for role in ['admin','reviewer','volunteer']:
            d.conn.execute('INSERT INTO users(email,role,active,trained) VALUES(?,?,1,1)',(role+'@example.org',role))
        d.conn.commit()
        feed = Feed()
        def client(role):
            local = runtime(d, role+'@example.org', MEDCRAWL_INCIDENTS=feed)
            return httpx.AsyncClient(transport=httpx.ASGITransport(app=local),base_url='http://test')
        path = '/api/workspace/scenarios'
        incidents = '/api/workspace/incidents'
        manual = dict(title='Review the schedule',description='Use this edited instruction.',audience='public',
                      provider='demo',model_name='brite-demo-local',model_label='Demo')
        async with client('admin') as a,client('volunteer') as v,client('reviewer') as r:
            for other in [v,r]:
                assert (await other.get(incidents)).status_code == 403
            assert feed.calls == 0
            item = (await a.get(incidents)).json()['items'][0]
            linked = dict(**manual,source_incident_id=item['id'],source_incident_revision=item['revision'])
            result = await a.post(path,json=linked)
            assert result.status_code == 201,result.text
            detail = path+'/'+result.json()['id']
            assert (await a.get(detail)).json()['source_incident'] == dict(id='report-1',status='approved')
            assert 'source_incident' not in (await v.get(detail)).json()
            feed.item['revision'] = 'b'*64
            assert (await a.get(detail)).json()['source_incident']['status'] == 'updated'
            assert (await a.post(path,json=linked)).status_code == 409
            feed.item = None
            withdrawn = (await a.get(detail)).json()
            assert withdrawn['source_incident']['status'] == 'withdrawn'
            assert withdrawn['description'] == manual['description']
            assert (await a.post(path,json=linked)).status_code == 409
            assert (await a.get(incidents)).json()['items'] == []
            feed.offline = True
            assert (await a.get(incidents)).status_code == 503
            assert (await a.post(path,json=linked)).status_code == 503
            assert (await a.get(detail)).json()['source_incident']['status'] == 'unavailable'
            assert (await a.post(path,json=manual)).status_code == 201
            assert d.conn.execute('SELECT COUNT(*) FROM scenarios').fetchone()[0] == 2
    asyncio.run(go())
