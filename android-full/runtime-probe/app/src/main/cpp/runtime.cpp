#include <jni.h>
#include <node.h>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <unistd.h>

// The qualification process starts a single embedded Node environment.
static std::string fromJava(JNIEnv* env, jstring value) {
  const char* p=env->GetStringUTFChars(value,nullptr);
  std::string result(p); env->ReleaseStringUTFChars(value,p); return result;
}
extern "C" JNIEXPORT jint JNICALL Java_org_pagekin_qualification_ProbeActivity_runNode(JNIEnv* env,jobject,jstring root,jstring cache,jstring home) {
  const auto dir=fromJava(env,root),tmp=fromJava(env,cache),data=fromJava(env,home);
  setenv("HOME",data.c_str(),1);setenv("TMPDIR",tmp.c_str(),1);
  if(chdir(dir.c_str())!=0)return -1;
  std::vector<std::string> args={"node","--max-old-space-size=512",dir+"/device-test.mjs"};
  size_t size=0;for(const auto& arg:args)size+=arg.size()+1;
  std::vector<char> storage(size);
  std::vector<char*> argv; size_t offset=0;
  for(const auto& arg:args){argv.push_back(storage.data()+offset);std::memcpy(storage.data()+offset,arg.c_str(),arg.size()+1);offset+=arg.size()+1;}
  argv.push_back(nullptr);
  return node::Start(static_cast<int>(args.size()),argv.data());
}
