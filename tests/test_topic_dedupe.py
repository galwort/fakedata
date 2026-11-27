import unittest
import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location('topic_dedupe', Path(__file__).resolve().parents[1] / 'api/topics/dedupe.py')
dedupe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dedupe)
review_topics = dedupe.review_topics

class Checks(unittest.TestCase):
    def test_lexical_alias_related_and_vague(self):
        known=['ai','weather','baseball']
        pools=(['ai','artificial-intelligence','weather-disasters','ancient-migration-pathways'],['weather-disasters','coffee'])
        def embed(xs):
            return [[1, len(x) / 20, x.count('a')/10] for x in xs]
        def judge(batch):
            out=[]
            for b in batch:
                topic=b['topic']
                self.assertNotEqual(topic,'ai')
                match=None
                if topic=='artificial-intelligence':
                    self.assertIn('ai',b['neighbors'])
                    status,match='duplicate','ai'
                elif topic=='ancient-migration-pathways':
                    status='unsuitable'
                else:
                    status='distinct'
                out.append({'index': b['index'], 'verdict':status,'match':match})
            return out
        self.assertEqual(review_topics(pools,known,embed,judge),[['weather-disasters'],['coffee']])

    def test_cross_source_semantic_collision(self):
        def judge(batch):
            self.assertIn('new-york-city',batch[1]['neighbors'])
            return [{'index':0,'verdict':'distinct','match':None},{'index':1,'verdict':'duplicate','match':'new-york-city'}]
        self.assertEqual(review_topics((['new-york-city'],['nyc']), ['baseball'],lambda x:[[1,2] for _ in x],judge),[['new-york-city'],[]])

    def test_missing_false_match_and_invalid_vectors_fail_closed(self):
        pools=(['coffee'],[])
        embed=lambda x:[[1,2] for _ in x]
        for bad in (lambda _:[],lambda _:[{'index':0,'verdict':'duplicate','match':'made-up'}],lambda _:[{'index':4,'verdict':'distinct','match':None}]):
            with self.assertRaises(ValueError):review_topics(pools,['ai'],embed,bad)
        with self.assertRaises(ValueError):review_topics(pools,['ai'],lambda x:[[1]],lambda x:[])
        with self.assertRaises(RuntimeError):review_topics(pools,['ai'],embed,lambda x:(_ for _ in ()).throw(RuntimeError('provider unavailable')))

    def test_hold_does_not_consume_publication_limit(self):
        pools=(['one','two','three','four'],[])
        def judge(batch):
            return [{'index':j['index'],'verdict':'uncertain' if j['index']==0 else 'distinct','match':None} for j in batch]
        self.assertEqual(review_topics(pools,['ai'],lambda x:[[1,2] for _ in x],judge,limit=2),[['two','three'],[]])

if __name__=='__main__':
    unittest.main()
