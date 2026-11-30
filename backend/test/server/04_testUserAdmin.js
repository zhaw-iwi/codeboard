var env = (process.env.NODE_ENV = process.env.NODE_ENV || 'test');

var app = require('../../server.js'),
  request = require('supertest'),
  express = require('express'),
  should = require('should'),
  bodyParser = require('body-parser'),
  expect = require('chai').expect;

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

var cookie, cookie2;
var req = request(app);

describe('Test Server: Users', function () {
  before(function (done) {
    req
      .post('/api/session')
      .send({ username: 'hce', password: '1234' })
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function (error, reply) {
        //console.log(reply);
        cookie = reply.headers['set-cookie'].pop().split(';')[0]; //.headers['set-cookie'];
        req
          .post('/api/session')
          .send({ username: 'martin', password: '1234' })
          .expect('Content-Type', /json/)
          .expect(200)
          .end(function (error, reply) {
            //console.log(reply);
            cookie2 = reply.headers['set-cookie'].pop().split(';')[0]; //.headers['set-cookie'];
            done();
          });
      });
  });

  it('User: access user information', function (done) {
    req
      .get('/api/users/hce')
      .set('cookie', cookie)
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function (error, reply) {
        if (error) return done(error);
        reply.body.username.should.equal('hce');
        reply.body.url.should.equal('http://codeboard.io/users/hce');
        reply.body.location.should.equal('Switzerland');
        reply.body.institution.should.equal('ETH Zurich');
        reply.body.imageUrl.should.equal('/images/users/defaults/smile6.png');
        done();
      });
  });

  it('User: modify own user setting', function (done) {
    req
      .put('/api/users/martin/settings')
      .set('cookie', cookie2)
      .send({
        location: 'Argentina',
        institution: 'Codeboard.io',
        url: 'http://se.inf.ethz.ch/people/nordio',
        role: 'admin',
      })
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function (error) {
        if (error) return done(error);
        req
          .get('/api/users/martin')
          .set('cookie', cookie2)
          .expect(200)
          .end(function (error, reply) {
            if (error) return done(error);
            reply.body.url.should.equal('http://se.inf.ethz.ch/people/nordio');
            reply.body.location.should.equal('Argentina');
            reply.body.institution.should.equal('Codeboard.io');
            req
              .get('/api/session')
              .set('cookie', cookie2)
              .expect(200)
              .end(function (error, reply) {
                if (error) return done(error);
                should(reply.body.role).not.equal('admin');
                done();
              });
          });
      });
  });

  it('User: fail to modify profile without signing in', function (done) {
    req
      .put('/api/users/hce/settings')
      .expect(401)
      .end(function (error) {
        if (error) return done(error);
        done();
      });
  });

  it('User: fail to modify profile of other user', function (done) {
    req
      .put('/api/users/hce/settings')
      .set('cookie', cookie2)
      .expect(401)
      .end(function (error) {
        if (error) return done(error);
        done();
      });
  });

  it('User: fail to sign in with wrong password', function (done) {
    req
      .post('/api/session')
      .send({ username: 'hce', password: 'Wrong1234' })
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function (error, reply) {
        reply.body.message.should.equal('Wrong username or password.');
        //console.log(reply);
        done();
      });
  });

  it('User: fail to sign in with payload', function (done) {
    req
      .post('/api/session')
      .send({ usernaWrong: 'hce', passw: 'Wrong1234' })
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function (error, reply) {
        //reply.body.message.should.equal('Wrong username or password.');
        //console.log(reply);
        done();
      });
  });

  it('User: access all projects of a user', function (done) {
    req
      .get('/api/users/hce/projects')
      .set('cookie', cookie)
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function (error, reply) {
        if (error) return done(error);
        //console.log(reply.body);
        expect(reply.body.ownerSet).to.have.length.above(8);
        done();
      });
  });

  it('User: access all projects of a user without signing in', function (done) {
    req
      .get('/api/users/hce/projects')
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function (error, reply) {
        if (error) return done(error);
        //console.log(reply.body);
        expect(reply.body.ownerSet).to.have.length.above(6);
        done();
      });
  });

  /*
  TODO: Write test for file upload
  it('User: upload picture', function(done) {
    var payload = {

    };

    req
      .post('/api/users/hce/settings/userImage')
      .expect('Content-Type', /json/)
      .expect(200)
      .end(function(error, reply) {
        if(error) return done(error);
        //console.log(reply.body);
        expect(reply.body.ownerSet).to.have.length.above(6);
        done()
      });
  });
  */
});
